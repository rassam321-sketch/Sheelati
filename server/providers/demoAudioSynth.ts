import { PreviewVariant } from './types';

/**
 * Studio-Grade Gulf-Maqam DSP Audio Synthesizer & Multi-Track Mixer.
 *
 * Key DSP guarantees (fixes all prior preview distortion & glitch bugs):
 * - 44.1 kHz / 48 kHz Stereo rendering for both previews and studio masters (eliminates 16 kHz aliasing).
 * - Strict sample-by-sample Phase Accumulators on every oscillator & drum sweep (zero FM chirp / negative-frequency laser glitches).
 * - Physical-modeling Karplus-Strong plucked Oud tuned to authentic Arabic Maqams.
 * - Biquad bandpass-filtered 4-tap Gulf hand claps (الصفقة) — zero raw white-noise static hiss.
 * - Continuous phase-coherent bass/strings pad with smooth bar cross-glides — zero bar-boundary clicks.
 * - Dry/wet separated low-pass damped stereo hall reverb & echo — zero runaway metallic feedback howl.
 * - Zero piercing watermark beeps; smooth DC-blocking, 3-band Biquad EQ, soft limiter, and -1 dBFS normalization.
 */

const TWO_PI = Math.PI * 2;

// Microtonal/quarter-tone aware pitch ratios relative to root D3 (146.83 Hz)
export const MAQAM_SCALES: Record<string, number[]> = {
  bayati: [1.0, 1.0905, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2.0], // D, E-half-flat, F, G, A, Bb, C, D
  hijaz: [1.0, 1.0595, 1.2599, 1.3348, 1.4983, 1.5874, 1.7818, 2.0], // D, Eb, F#, G, A, Bb, C, D
  saba: [1.0, 1.0905, 1.1892, 1.2599, 1.4983, 1.5874, 1.7818, 2.0], // D, E-half-flat, F, Gb, A, Bb, C, D
  rast: [1.0, 1.1225, 1.224, 1.3348, 1.4983, 1.6818, 1.834, 2.0], // Rast intervals
  nahawand: [1.0, 1.1225, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2.0], // Natural minor
  kurd: [1.0, 1.0595, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2.0], // Phrygian Kurd
  ajam: [1.0, 1.1225, 1.2599, 1.3348, 1.4983, 1.6818, 1.8877, 2.0], // Major Ajam
};

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function seededRandom(state: { s: number }): number {
  state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
  return state.s / 0xffffffff;
}

export interface TrackMixLevels {
  lead: number; // 0..100 (Vocal / Nay melody lead)
  oud: number; // 0..100
  daf: number; // 0..100
  claps: number; // 0..100
  strings: number; // 0..100
  bass: number; // 0..100
}

export interface CustomRhythmGrid {
  dum: number[]; // 16 steps (0 or 1)
  tak: number[]; // 16 steps (0 or 1)
  claps: number[]; // 16 steps (0 or 1)
  oud: number[]; // 16 steps (0 or 1)
}

export interface SynthOptions {
  audioSeed: string;
  variant: PreviewVariant;
  maqam: string;
  bpm: number;
  regionalStyle: string;
  isMaster: boolean;
  bitDepth: 16 | 24;
  reverb: number; // 0-100
  reverbType?: 'majlis' | 'hall' | 'plate' | 'arena' | 'desert_canyon' | 'cathedral';
  reverbDecaySec?: number; // 0.6..6.0
  reverbPreDelayMs?: number; // 0..120
  reverbDampingHz?: number; // 1400..9000
  reverbLowCutHz?: number; // 80..500
  reverbShimmer?: number; // 0..100
  echo: number; // 0-100
  echoMode?: 'stereo' | 'ping_pong' | 'slapback' | 'tape_warm';
  echoSync?: '1/8' | '3/16' | '1/4' | '3/8';
  echoFeedback?: number; // 0..72
  echoToneHz?: number; // 1200..7500
  vocalFxSend?: number; // 0..150
  stereoWidth: number; // 0-100
  noMusic?: boolean;
  durationSec?: number;
  mix?: Partial<TrackMixLevels>;
  rhythmGrid?: Partial<CustomRhythmGrid>;
  eqLowDb?: number; // -12..+12
  eqMidDb?: number; // -12..+12
  eqHighDb?: number; // -12..+12
  trimStartSec?: number;
  trimEndSec?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  vocalWavBuffer?: Buffer; // Optional real Gemini TTS Arabic vocal WAV to blend into mix
  performanceType?: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
  vocalBalance?: number; // 0..100 (higher = artist voice more prominent over music)
  exactBpm?: boolean; // When true, uses opts.bpm directly without applying a second variant BPM offset
  melodyPattern?: number[]; // Optional custom 16-step Maqam melody (-1 = rest, 0..7 = scale degree)
  leadTimbre?: 'nay' | 'oud_lead' | 'rababa';
  vocalEntryDelaySec?: number; // Optional delay before artist vocal enters (default 1.0s)
  sections?: SynthSectionBlock[]; // Optional Shayla section timeline (intro / verse / chorus / outro)
  gulfChorusMode?: 'off' | 'raddat' | 'majlis_choir' | 'ardah_chant';
  gulfChorusLevel?: number; // 0..100
  gulfChorusSpread?: number; // 0..100
  gulfChorusHarmonyInterval?: 'unison' | 'third' | 'fifth' | 'octave';
  gulfChorusOnlyInChorus?: boolean;
}

export interface SynthSectionBlock {
  kind: 'intro' | 'verse' | 'chorus' | 'outro';
  bars: number;
  energy: number;
  activeStems: {
    lead: boolean;
    oud: boolean;
    daf: boolean;
    claps: boolean;
    strings: boolean;
    bass: boolean;
  };
  transitionOut: 'none' | 'gulf_roll' | 'clap_pickup' | 'dramatic_pause';
  hemistichPause: boolean;
  melodyOctaveLift?: boolean;
}

function resolveSynthSectionAtStep(
  globalStep: number,
  sections?: SynthSectionBlock[]
): { section: SynthSectionBlock; isLastBar: boolean } | null {
  if (!sections || sections.length === 0) return null;
  const totalBars = sections.reduce((sum, s) => sum + Math.max(1, Math.min(8, Math.round(s.bars || 1))), 0);
  if (totalBars <= 0) return null;
  const barIdx = Math.floor(Math.max(0, globalStep) / 16) % totalBars;
  let cursor = 0;
  for (const s of sections) {
    const bars = Math.max(1, Math.min(8, Math.round(s.bars || 1)));
    if (barIdx < cursor + bars) {
      return { section: s, isLastBar: barIdx - cursor === bars - 1 };
    }
    cursor += bars;
  }
  return { section: sections[sections.length - 1], isLastBar: true };
}

/**
 * Priority 6: Maps user-configured frontend instrument sliders (params.instruments)
 * directly to DSP TrackMixLevels so instrument controls audibly change generated previews.
 */
export function mapInstrumentsToTrackMix(
  instruments: Array<{ id: string; intensity: number }> | undefined,
  variant: PreviewVariant,
  noMusic: boolean
): Partial<TrackMixLevels> | undefined {
  if (!instruments || instruments.length === 0) {
    return undefined;
  }

  const byId = new Map<string, number>();
  for (const item of instruments) {
    if (item && typeof item.id === 'string' && Number.isFinite(Number(item.intensity))) {
      byId.set(item.id.toLowerCase(), Math.max(0, Math.min(100, Number(item.intensity))));
    }
  }

  const pickMax = (keys: string[], fallback: number): number => {
    let found = false;
    let maxVal = 0;
    for (const k of keys) {
      if (byId.has(k)) {
        found = true;
        maxVal = Math.max(maxVal, byId.get(k)!);
      }
    }
    return found ? maxVal : fallback;
  };

  // Variant weighting modulates baseline subtly while honoring user's exact slider intensities
  const oud = noMusic
    ? 0
    : pickMax(['oud', 'rababa'], variant === 'A' ? 84 : 70);
  const daf = pickMax(
    ['traditional_percussion', 'daf', 'drums', 'gulf_rhythms'],
    noMusic ? 36 : variant === 'C' ? 88 : 74
  );
  const claps = pickMax(['claps'], variant === 'C' ? 82 : 66);
  const strings = noMusic
    ? 0
    : pickMax(['strings', 'cinematic_layers', 'nay'], variant === 'B' ? 72 : variant === 'C' ? 62 : 40);
  const bass = noMusic
    ? 0
    : pickMax(['bass'], variant === 'C' ? 78 : variant === 'B' ? 68 : 44);

  return { oud, daf, claps, strings, bass };
}

// --- 2nd-order Biquad Filter (Audio EQ Cookbook) ---
interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function makeBandpassCoeffs(sampleRate: number, fc: number, q: number): BiquadCoeffs {
  const w0 = (TWO_PI * fc) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: alpha / a0,
    b1: 0,
    b2: -alpha / a0,
    a1: (-2 * Math.cos(w0)) / a0,
    a2: (1 - alpha) / a0,
  };
}

function makeLowShelfCoeffs(sampleRate: number, fc: number, gainDb: number): BiquadCoeffs {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (TWO_PI * fc) / sampleRate;
  const cosW0 = Math.cos(w0);
  const alpha = (Math.sin(w0) / 2) * Math.sqrt(2);
  const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
  const a0 = A + 1 + (A - 1) * cosW0 + twoSqrtAAlpha;
  return {
    b0: (A * (A + 1 - (A - 1) * cosW0 + twoSqrtAAlpha)) / a0,
    b1: (2 * A * (A - 1 - (A + 1) * cosW0)) / a0,
    b2: (A * (A + 1 - (A - 1) * cosW0 - twoSqrtAAlpha)) / a0,
    a1: (-2 * (A - 1 + (A + 1) * cosW0)) / a0,
    a2: (A + 1 + (A - 1) * cosW0 - twoSqrtAAlpha) / a0,
  };
}

function makeHighShelfCoeffs(sampleRate: number, fc: number, gainDb: number): BiquadCoeffs {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (TWO_PI * fc) / sampleRate;
  const cosW0 = Math.cos(w0);
  const alpha = (Math.sin(w0) / 2) * Math.sqrt(2);
  const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
  const a0 = A + 1 - (A - 1) * cosW0 + twoSqrtAAlpha;
  return {
    b0: (A * (A + 1 + (A - 1) * cosW0 + twoSqrtAAlpha)) / a0,
    b1: (-2 * A * (A - 1 + (A + 1) * cosW0)) / a0,
    b2: (A * (A + 1 + (A - 1) * cosW0 - twoSqrtAAlpha)) / a0,
    a1: (2 * (A - 1 - (A + 1) * cosW0)) / a0,
    a2: (A + 1 - (A - 1) * cosW0 - twoSqrtAAlpha) / a0,
  };
}

function makePeakingCoeffs(sampleRate: number, fc: number, q: number, gainDb: number): BiquadCoeffs {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (TWO_PI * fc) / sampleRate;
  const cosW0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha / A;
  return {
    b0: (1 + alpha * A) / a0,
    b1: (-2 * cosW0) / a0,
    b2: (1 - alpha * A) / a0,
    a1: (-2 * cosW0) / a0,
    a2: (1 - alpha / A) / a0,
  };
}

function applyBiquadInPlace(buf: Float32Array, c: BiquadCoeffs): void {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x0 = buf[i];
    const y0 = c.b0 * x0 + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    buf[i] = y0;
  }
}

// --- Karplus-Strong Plucked Oud Note ---
function renderOudPluck(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  freq: number,
  durationSec: number,
  sampleRate: number,
  gain: number,
  panL: number,
  panR: number,
  rng: { s: number }
): void {
  const period = Math.max(16, Math.round(sampleRate / Math.max(70, Math.min(1200, freq))));
  const ring = new Float32Array(period);
  // Warm low-passed initial plectrum (Risha) excitation — soft woody attack, no harsh fizz
  let lp = 0;
  for (let i = 0; i < period; i++) {
    const raw = seededRandom(rng) * 2 - 1;
    lp = lp * 0.65 + raw * 0.35;
    ring[i] = lp * Math.sin((Math.PI * i) / period);
  }

  const lenSamples = Math.min(Math.floor(durationSec * sampleRate), left.length - startIdx);
  if (lenSamples <= 0) return;

  let ptr = 0;
  let prevSample = 0;
  // Smooth woody body tone
  const damping = 0.4955;
  for (let i = 0; i < lenSamples; i++) {
    const curr = ring[ptr];
    const next = ring[(ptr + 1) % period];
    const filtered = (curr + next) * damping;
    ring[ptr] = filtered;
    ptr = (ptr + 1) % period;

    // Gentle 1-pole body warmth & fade-out tail
    const warm = prevSample * 0.35 + curr * 0.65;
    prevSample = warm;
    const attack = i < 90 ? i / 90 : 1;
    const tail = i > lenSamples - 350 ? (lenSamples - i) / 350 : 1;
    const sample = warm * gain * attack * tail;

    left[startIdx + i] += sample * panL;
    right[startIdx + i] += sample * panR;
  }
}

// --- Authentic Frame Drum (Daf / Tar Dum) with Phase Accumulator ---
function renderDafDum(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  sampleRate: number,
  gain: number
): void {
  const hitLen = Math.min(Math.floor(0.28 * sampleRate), left.length - startIdx);
  if (hitLen <= 0) return;

  let phase1 = 0;
  let phase2 = 0;
  for (let i = 0; i < hitLen; i++) {
    const t = i / sampleRate;
    // Smooth downward drum membrane pitch bend (118Hz -> 58Hz), strictly phase-accumulated!
    const f1 = 58 + 60 * Math.exp(-t * 24);
    const f2 = f1 * 1.56; // Circular frame drum natural 2nd mode
    phase1 += (TWO_PI * f1) / sampleRate;
    phase2 += (TWO_PI * f2) / sampleRate;
    if (phase1 > TWO_PI) phase1 -= TWO_PI;
    if (phase2 > TWO_PI) phase2 -= TWO_PI;

    const attack = Math.min(1, t / 0.004);
    const env1 = attack * Math.exp(-t * 10.5);
    const env2 = attack * Math.exp(-t * 28);
    const sample = (Math.sin(phase1) * env1 * 0.85 + Math.sin(phase2) * env2 * 0.22) * gain;
    left[startIdx + i] += sample;
    right[startIdx + i] += sample;
  }
}

// --- Crisp Frame Drum Rim Tap (Daf / Tar Tak) ---
function renderDafTak(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  sampleRate: number,
  gain: number,
  rng: { s: number }
): void {
  const hitLen = Math.min(Math.floor(0.085 * sampleRate), left.length - startIdx);
  if (hitLen <= 0) return;

  const temp = new Float32Array(hitLen);
  let phase = 0;
  for (let i = 0; i < hitLen; i++) {
    const t = i / sampleRate;
    const f = 260 + 180 * Math.exp(-t * 55);
    phase += (TWO_PI * f) / sampleRate;
    const snap = (seededRandom(rng) * 2 - 1) * Math.exp(-t * 70) * 0.5;
    const tone = Math.sin(phase) * Math.exp(-t * 36) * 0.6;
    temp[i] = (snap + tone) * Math.min(1, t / 0.002);
  }
  applyBiquadInPlace(temp, makeBandpassCoeffs(sampleRate, 1550, 1.4));
  for (let i = 0; i < hitLen; i++) {
    const s = temp[i] * gain * 1.6;
    left[startIdx + i] += s * 0.92;
    right[startIdx + i] += s * 1.08;
  }
}

// --- Authentic Gulf Group Hand Claps (الصفقة الخليجية) via Biquad Bandpass ---
function renderGulfClap(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  sampleRate: number,
  gain: number,
  rng: { s: number }
): void {
  const clapLen = Math.min(Math.floor(0.14 * sampleRate), left.length - startIdx);
  if (clapLen <= 0) return;

  const tempL = new Float32Array(clapLen);
  const tempR = new Float32Array(clapLen);
  // 4 slightly offset human hand claps (0ms, 9ms, 19ms, 31ms)
  const tapOffsetsSec = [0, 0.009, 0.019, 0.031];
  const tapAmps = [0.65, 0.85, 0.72, 1.0];

  for (let k = 0; k < tapOffsetsSec.length; k++) {
    const offset = Math.floor(tapOffsetsSec[k] * sampleRate);
    const decay = k === 3 ? 28 : 65;
    for (let i = offset; i < clapLen; i++) {
      const dt = (i - offset) / sampleRate;
      const env = Math.min(1, dt / 0.0015) * Math.exp(-dt * decay) * tapAmps[k];
      tempL[i] += (seededRandom(rng) * 2 - 1) * env;
      tempR[i] += (seededRandom(rng) * 2 - 1) * env;
    }
  }

  // Bandpass filter around 1250 Hz (warm organic hand clap body — zero harsh static!)
  const bp = makeBandpassCoeffs(sampleRate, 1250, 1.65);
  applyBiquadInPlace(tempL, bp);
  applyBiquadInPlace(tempR, bp);

  for (let i = 0; i < clapLen; i++) {
    left[startIdx + i] += tempL[i] * gain * 0.95;
    right[startIdx + i] += tempR[i] * gain * 0.95;
  }
}

// --- Decode 16-bit PCM Mono/Stereo WAV (e.g. from Gemini TTS) & Resample Cleanly ---
function decodeAndResampleWav(wavBuffer: Buffer, targetSampleRate: number): Float32Array | null {
  if (!wavBuffer || wavBuffer.length < 44) return null;
  if (wavBuffer.toString('ascii', 0, 4) !== 'RIFF' || wavBuffer.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }

  let offset = 12;
  let numChannels = 1;
  let srcSampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ') {
      numChannels = wavBuffer.readUInt16LE(offset + 10);
      srcSampleRate = wavBuffer.readUInt32LE(offset + 12);
      bitsPerSample = wavBuffer.readUInt16LE(offset + 22);
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, wavBuffer.length - dataOffset);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || bitsPerSample !== 16 || srcSampleRate < 8000) return null;

  const bytesPerFrame = numChannels * 2;
  const srcFrames = Math.floor(dataSize / bytesPerFrame);
  if (srcFrames <= 0) return null;

  const monoSrc = new Float32Array(srcFrames);
  for (let i = 0; i < srcFrames; i++) {
    let sum = 0;
    for (let ch = 0; ch < numChannels; ch++) {
      sum += wavBuffer.readInt16LE(dataOffset + i * bytesPerFrame + ch * 2) / 32768;
    }
    monoSrc[i] = sum / numChannels;
  }

  if (srcSampleRate === targetSampleRate) return monoSrc;

  // Linear interpolation resampler
  const ratio = srcSampleRate / targetSampleRate;
  const dstLen = Math.floor(srcFrames / ratio);
  const resampled = new Float32Array(dstLen);
  for (let i = 0; i < dstLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = monoSrc[Math.min(idx, srcFrames - 1)];
    const s1 = monoSrc[Math.min(idx + 1, srcFrames - 1)];
    resampled[i] = s0 + (s1 - s0) * frac;
  }
  return resampled;
}

export function generateWaveformData(seed: string, variant: PreviewVariant, bars = 64): number[] {
  const rng = { s: hashSeed(`${seed}-${variant}-wave-v2`) };
  const waveform: number[] = [];
  for (let i = 0; i < bars; i++) {
    const pos = i / bars;
    let env = 0.45;
    if (pos < 0.1) env = 0.22 + pos * 3.0;
    else if (pos < 0.48) env = 0.56 + Math.sin(pos * Math.PI * 8) * 0.16;
    else if (pos < 0.85) env = variant === 'C' ? 0.84 : variant === 'B' ? 0.74 : 0.66;
    else env = Math.max(0.18, 0.82 - (pos - 0.85) * 4.2);

    const variance = (seededRandom(rng) - 0.5) * 0.22;
    waveform.push(Math.round(Math.min(0.96, Math.max(0.14, env + variance)) * 100) / 100);
  }
  return waveform;
}

export function extractWaveformFromSamples(left: Float32Array, right: Float32Array, bars = 64): number[] {
  const total = left.length;
  if (total === 0) return Array(bars).fill(0.2);
  const block = Math.max(1, Math.floor(total / bars));
  const peaks: number[] = [];
  let globalMax = 0.001;
  for (let b = 0; b < bars; b++) {
    const start = b * block;
    const end = Math.min(total, start + block);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const m = (left[i] + right[i]) * 0.5;
      sumSq += m * m;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    peaks.push(rms);
    if (rms > globalMax) globalMax = rms;
  }
  return peaks.map((p) => Math.round(Math.max(0.12, Math.min(0.98, p / globalMax)) * 100) / 100);
}

export function getDefaultRhythmForStyle(
  variant: PreviewVariant,
  regionalStyle: string
): CustomRhythmGrid {
  const style = (regionalStyle || '').toLowerCase();

  if (style.includes('khobaiti')) {
    return {
      dum: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
      tak: [0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1],
      claps: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      oud: [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0],
    };
  }
  if (style.includes('dosari')) {
    return {
      dum: [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0],
      tak: [0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      oud: [1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
    };
  }
  if (style.includes('adani')) {
    return {
      dum: [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0],
      tak: [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
      oud: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
    };
  }
  if (style.includes('khatwah') || style.includes('janoubi')) {
    return {
      dum: [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      tak: [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0],
      claps: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      oud: [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0],
    };
  }
  if (style.includes('hajeeni')) {
    return {
      dum: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
      tak: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      oud: [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0],
    };
  }
  if (style.includes('naqouz')) {
    return {
      dum: [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0],
      tak: [0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0],
      claps: [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
      oud: [1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0],
    };
  }
  if (style.includes('yanbawi') || style.includes('hijazi')) {
    return {
      dum: [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
      tak: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
      claps: [0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0],
      oud: [1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0],
    };
  }
  if (style.includes('badawi')) {
    return {
      dum: [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
      tak: [0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1],
      oud: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    };
  }
  if (style.includes('zaffa')) {
    return {
      dum: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0],
      tak: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      oud: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0],
    };
  }
  if (style.includes('ardah') || variant === 'C') {
    return {
      dum: [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
      tak: [0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      oud: [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
    };
  }
  if (style.includes('samri') || style.includes('najdi') || variant === 'A') {
    return {
      dum: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
      tak: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      oud: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
    };
  }
  // Modern Gulf / Khaleeji 4/4 (Variant B)
  return {
    dum: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0],
    tak: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0],
    claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    oud: [1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0],
  };
}

export function synthesizeShaylaWav(opts: SynthOptions): Buffer {
  // Always render at high-fidelity stereo 44.1 kHz (or 48 kHz for 24-bit studio masters) — zero 16kHz aliasing!
  const sampleRate = opts.isMaster && opts.bitDepth === 24 ? 48000 : 44100;
  const channels = 2;
  const decodedVocal = opts.vocalWavBuffer ? decodeAndResampleWav(opts.vocalWavBuffer, sampleRate) : null;
  const vocalDurationSec = decodedVocal ? decodedVocal.length / sampleRate : 0;
  const baseDur = opts.durationSec ?? (opts.isMaster ? 26 : 18);
  const adaptedDur =
    decodedVocal && !opts.durationSec
      ? Math.max(baseDur, Math.min(36, Math.ceil(vocalDurationSec + 2.8)))
      : baseDur;
  const rawDurationSec = Math.max(6, Math.min(60, adaptedDur));
  const totalSamples = Math.floor(sampleRate * rawDurationSec);

  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const scale = MAQAM_SCALES[(opts.maqam || 'bayati').toLowerCase()] || MAQAM_SCALES.bayati;
  const rootFreq =
    opts.variant === 'A' ? 146.83 : opts.variant === 'B' ? 164.81 : 130.81; // D3 / E3 / C3
  const rawBpm = Number(opts.bpm) || 100;
  const effectiveBpm = opts.exactBpm
    ? Math.max(65, Math.min(155, rawBpm))
    : Math.max(
        65,
        Math.min(155, rawBpm + (opts.variant === 'C' ? 10 : opts.variant === 'A' ? -4 : 2))
      );
  const beatDur = 60 / effectiveBpm;
  const stepDur = beatDur / 4; // 16th-note resolution (16 steps = 1 full 4/4 bar)
  const rng = { s: hashSeed(`${opts.audioSeed}-${opts.variant}-v2`) };

  // Mix levels (0..100)
  const mix: TrackMixLevels = {
    lead: opts.mix?.lead ?? (decodedVocal ? 92 : 78),
    oud: opts.noMusic ? 0 : (opts.mix?.oud ?? (opts.variant === 'A' ? 84 : 72)),
    daf: opts.mix?.daf ?? (opts.noMusic ? 38 : opts.variant === 'C' ? 88 : 74),
    claps: opts.mix?.claps ?? (opts.variant === 'C' ? 82 : 66),
    strings: opts.noMusic ? 0 : (opts.mix?.strings ?? (opts.variant === 'B' ? 72 : opts.variant === 'C' ? 64 : 40)),
    bass: opts.noMusic ? 0 : (opts.mix?.bass ?? (opts.variant === 'C' ? 78 : opts.variant === 'B' ? 68 : 44)),
  };

  const defaultGrid = getDefaultRhythmForStyle(opts.variant, opts.regionalStyle);
  const grid: CustomRhythmGrid = {
    dum: opts.rhythmGrid?.dum && opts.rhythmGrid.dum.length === 16 ? opts.rhythmGrid.dum : defaultGrid.dum,
    tak: opts.rhythmGrid?.tak && opts.rhythmGrid.tak.length === 16 ? opts.rhythmGrid.tak : defaultGrid.tak,
    claps: opts.rhythmGrid?.claps && opts.rhythmGrid.claps.length === 16 ? opts.rhythmGrid.claps : defaultGrid.claps,
    oud: opts.rhythmGrid?.oud && opts.rhythmGrid.oud.length === 16 ? opts.rhythmGrid.oud : defaultGrid.oud,
  };

  // Authentic Arabic Maqam melodic phrases (-1 denotes a natural breath rest)
  const melodyPhrases: Record<PreviewVariant, number[]> = {
    A: [0, 2, 3, 4, 3, 2, 1, 0, -1, 4, 5, 4, 3, 2, 1, 0], // Classic Najdi descent with breath pause
    B: [0, 3, 4, 5, 4, 3, 2, -1, 3, 5, 6, 5, 4, 3, 2, 0], // Modern Gulf lyrical contour
    C: [4, 4, 5, 7, 5, 4, 3, -1, 7, 6, 5, 4, 3, 2, 0, -1], // Energetic Ardah call-and-response
  };
  const customPattern =
    Array.isArray(opts.melodyPattern) && opts.melodyPattern.length === 16
      ? opts.melodyPattern.map((v) => {
          const n = Math.round(Number(v));
          if (!Number.isFinite(n) || n < 0) return -1;
          return Math.min(7, n);
        })
      : null;
  const pattern = customPattern || melodyPhrases[opts.variant] || melodyPhrases.A;
  const leadTimbre = opts.leadTimbre || 'nay';

  const activeSections =
    Array.isArray(opts.sections) && opts.sections.length > 0 ? opts.sections : undefined;

  // =========================================================================
  // TRACK 1 (Instrumental Lead): Expressive Arabic Nay / Oud Lead / Rababa
  // (When real Gemini artist vocal is present, it is mixed with studio EQ & auto-ducking after the instrumental bed)
  // =========================================================================
  const leadGain = (mix.lead / 100) * 0.34;
  if (!decodedVocal && leadGain > 0.001) {
    const noteDur = customPattern ? stepDur * 2 : beatDur * (opts.variant === 'C' ? 0.75 : 1.0);
    const numNotes = Math.floor((rawDurationSec - 1.2) / noteDur);
    let phase1 = 0;
    let phase2 = 0;
    let phase3 = 0;
    let prevDeg = 0;

    for (let n = 0; n < numNotes; n++) {
      const rawDeg = pattern[n % pattern.length];
      if (rawDeg < 0) continue; // Natural breath rest between poetic hemistichs!

      const startSec = (customPattern ? 0.5 : 1.0) + n * noteDur;
      const approxStep = Math.floor(startSec / stepDur);
      const secInfo = resolveSynthSectionAtStep(approxStep, activeSections);
      if (secInfo) {
        if (!secInfo.section.activeStems.lead) continue;
        if (secInfo.isLastBar && secInfo.section.transitionOut === 'dramatic_pause' && approxStep % 16 >= 14) {
          continue;
        }
      }
      const secEnergy = secInfo ? Math.max(0.35, Math.min(1.28, (secInfo.section.energy || 100) / 100)) : 1.0;
      const deg =
        secInfo?.section.melodyOctaveLift && rawDeg <= 4 && n % 4 === 0 ? rawDeg + 2 : rawDeg;

      const startIdx = Math.floor(startSec * sampleRate);
      const lenSamples = Math.min(Math.floor(noteDur * 0.88 * sampleRate), totalSamples - startIdx);
      if (lenSamples <= 0) continue;

      const targetFreq = rootFreq * 2 * scale[deg % scale.length] * (deg >= 7 ? 2 : 1);
      const prevFreq = rootFreq * 2 * scale[Math.max(0, prevDeg) % scale.length];
      prevDeg = deg;
      const isResponse = n % 16 >= 8;

      if (leadTimbre === 'oud_lead') {
        renderOudPluck(
          left,
          right,
          startIdx,
          targetFreq * 0.5,
          Math.min(0.9, noteDur * 1.35),
          sampleRate,
          leadGain * 1.15 * secEnergy,
          isResponse ? 0.92 : 1.0,
          isResponse ? 1.0 : 0.92,
          rng
        );
        continue;
      }

      for (let i = 0; i < lenSamples; i++) {
        const t = i / sampleRate;
        const attack = Math.min(1, t / (leadTimbre === 'rababa' ? 0.085 : 0.06));
        const release = Math.min(1, (lenSamples - i) / (sampleRate * 0.095));
        const env = attack * release;

        // Smooth Arabic micro-slide from previous note (first 45ms) + gentle delayed vibrato
        const glideRatio = t < 0.045 ? t / 0.045 : 1;
        const baseFreq = prevFreq + (targetFreq - prevFreq) * (0.65 + 0.35 * glideRatio);
        const vibDepth = t > 0.14 ? Math.min(1, (t - 0.14) / 0.15) * (leadTimbre === 'rababa' ? 0.007 : 0.0045) : 0;
        const instFreq = baseFreq * (1 + vibDepth * Math.sin(TWO_PI * 5.2 * t));

        // Phase accumulation guarantees 100% pure pitch modulation!
        phase1 += (TWO_PI * instFreq) / sampleRate;
        phase2 += (TWO_PI * instFreq * 2) / sampleRate;
        phase3 += (TWO_PI * instFreq * 3) / sampleRate;
        if (phase1 > TWO_PI) phase1 -= TWO_PI;
        if (phase2 > TWO_PI) phase2 -= TWO_PI;
        if (phase3 > TWO_PI) phase3 -= TWO_PI;

        const tone =
          leadTimbre === 'rababa'
            ? 0.56 * Math.sin(phase1) + 0.28 * Math.sin(phase2) + 0.16 * Math.sin(phase3)
            : 0.74 * Math.sin(phase1) + 0.20 * Math.sin(phase2) + 0.06 * Math.sin(phase3);

        const s = tone * env * leadGain * secEnergy;
        const panL = isResponse ? 0.88 : 1.0;
        const panR = isResponse ? 1.0 : 0.88;
        left[startIdx + i] += s * panL;
        right[startIdx + i] += s * panR;
      }
    }
  }

  // =========================================================================
  // TRACK 1b: Synthesized Gulf Backing Choir & Maqam Harmony Layer
  // =========================================================================
  const gulfChorusMode = opts.gulfChorusMode || 'off';
  const gulfChorusLevel = Math.max(0, Math.min(100, Number(opts.gulfChorusLevel ?? 58))) / 100;
  const gulfChorusSpread = Math.max(0.2, Math.min(0.95, (Number(opts.gulfChorusSpread ?? 80) / 100) * 0.9));
  const gulfChorusInterval = opts.gulfChorusHarmonyInterval || 'fifth';
  const gulfChorusOnlyInChorus = Boolean(opts.gulfChorusOnlyInChorus);

  if (gulfChorusMode !== 'off' && gulfChorusLevel > 0.02 && mix.lead > 0) {
    const choirSteps = Math.floor(rawDurationSec / stepDur);
    const hasVocalLayer = Boolean(decodedVocal);
    const underVocalScale = hasVocalLayer ? 0.52 : 0.88;
    const degShift = gulfChorusInterval === 'third' ? 2 : gulfChorusInterval === 'fifth' ? 4 : 0;

    for (let step = 0; step < choirSteps; step++) {
      const cyc = step % 16;
      const secInfo = resolveSynthSectionAtStep(step, activeSections);
      const sec = secInfo?.section ?? null;
      if (gulfChorusOnlyInChorus && sec && sec.kind !== 'chorus') continue;
      if (sec && !sec.activeStems.lead) continue;
      if (sec?.hemistichPause && (cyc === 7 || cyc === 15)) continue;

      const rawDeg = pattern[cyc];
      if (rawDeg < 0) continue;

      const shouldSing =
        gulfChorusMode === 'raddat'
          ? cyc >= 8 && cyc % 2 === 0
          : gulfChorusMode === 'ardah_chant'
          ? cyc % 2 === 0
          : cyc % 4 === 0 || cyc === 10 || cyc === 14;
      if (!shouldSing) continue;

      const harmDeg = rawDeg + degShift;
      const octMult = gulfChorusInterval === 'octave' ? 2.0 : harmDeg >= 7 ? 2.0 : 1.0;
      const baseFreq = rootFreq * scale[harmDeg % scale.length] * octMult;
      const choirDur = stepDur * (gulfChorusMode === 'majlis_choir' ? 3.1 : gulfChorusMode === 'ardah_chant' ? 2.0 : 2.4);
      const startIdx = Math.floor(step * stepDur * sampleRate);
      const len = Math.min(Math.floor(choirDur * sampleRate), totalSamples - startIdx);
      if (len <= 0) continue;

      const secEnergy = sec ? Math.max(0.35, Math.min(1.28, (sec.energy || 100) / 100)) : 1.0;
      const chorusBoost = sec?.kind === 'chorus' ? 1.2 : 1.0;
      const choirGain = 0.085 * (mix.lead / 100) * gulfChorusLevel * underVocalScale * chorusBoost * secEnergy;

      // Two gently detuned stereo vocal-formant voices (-7 / +7 cents)
      const freqL = baseFreq * 0.996;
      const freqR = baseFreq * 1.004;
      let phL = 0;
      let phR = 0;
      const panLeftL = 0.5 + gulfChorusSpread * 0.48;
      const panLeftR = 0.5 - gulfChorusSpread * 0.48;

      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const att = Math.min(1, t / 0.075);
        const rel = Math.min(1, (len - i) / (sampleRate * 0.11));
        const env = att * rel;
        const vib = 1 + 0.0035 * Math.sin(TWO_PI * 4.8 * t);
        phL += (TWO_PI * freqL * vib) / sampleRate;
        phR += (TWO_PI * freqR * vib) / sampleRate;
        if (phL > TWO_PI) phL -= TWO_PI;
        if (phR > TWO_PI) phR -= TWO_PI;

        // Warm Arabic vowel harmonic blend ("Aah / Ooh")
        const voiceL = (0.62 * Math.sin(phL) + 0.26 * Math.sin(phL * 2) + 0.12 * Math.sin(phL * 3)) * env * choirGain;
        const voiceR = (0.62 * Math.sin(phR) + 0.26 * Math.sin(phR * 2) + 0.12 * Math.sin(phR * 3)) * env * choirGain;

        left[startIdx + i] += voiceL * panLeftL + voiceR * panLeftR;
        right[startIdx + i] += voiceR * panLeftL + voiceL * panLeftR;
      }
    }
  }

  // =========================================================================
  // TRACK 2, 3, 4: 16-Step Gulf Percussion (Daf Dum, Tak, Claps) + Plucked Oud + Section Fills
  // =========================================================================
  const totalSteps = Math.floor(rawDurationSec / stepDur);
  const dafGain = (mix.daf / 100) * 0.42;
  const clapGain = (mix.claps / 100) * 0.24;
  const oudGain = (mix.oud / 100) * 0.36;

  for (let step = 0; step < totalSteps; step++) {
    const startIdx = Math.floor(step * stepDur * sampleRate);
    const cyc = step % 16;

    const secInfo = resolveSynthSectionAtStep(step, activeSections);
    const sec = secInfo?.section ?? null;
    const isLastBar = Boolean(secInfo?.isLastBar);
    const transitionOut = isLastBar && sec ? sec.transitionOut : 'none';
    const energyScale = sec ? Math.max(0.35, Math.min(1.28, (sec.energy || 100) / 100)) : 1.0;

    const isDramaticDrop = transitionOut === 'dramatic_pause' && cyc >= 14;
    const isHemistichBreath = Boolean(sec?.hemistichPause) && (cyc === 7 || cyc === 15);
    const isGulfRollFill = transitionOut === 'gulf_roll' && cyc >= 12;
    const isClapPickupFill = transitionOut === 'clap_pickup' && cyc >= 13;

    if (isGulfRollFill) {
      const rise = 0.72 + ((cyc - 12) / 3) * 0.45;
      if (dafGain > 0.001) {
        if (cyc === 12 || cyc === 14) {
          renderDafDum(left, right, startIdx, sampleRate, dafGain * energyScale * rise);
        }
        renderDafTak(left, right, startIdx, sampleRate, dafGain * 0.56 * energyScale * rise, rng);
        if (cyc === 15) {
          const halfIdx = Math.floor((step + 0.5) * stepDur * sampleRate);
          if (halfIdx < totalSamples) {
            renderDafTak(left, right, halfIdx, sampleRate, dafGain * 0.62 * energyScale, rng);
          }
        }
      }
    } else if (isClapPickupFill) {
      const rise = 0.8 + ((cyc - 13) / 2) * 0.35;
      if (clapGain > 0.001) {
        renderGulfClap(left, right, startIdx, sampleRate, clapGain * energyScale * rise, rng);
      }
      if (cyc === 15 && dafGain > 0.001) {
        renderDafDum(left, right, startIdx, sampleRate, dafGain * energyScale * 1.08);
      }
    } else if (!isDramaticDrop) {
      const dafOn = sec ? sec.activeStems.daf : true;
      const clapsOn = sec ? sec.activeStems.claps : true;

      if (dafOn && !isHemistichBreath && dafGain > 0.001 && grid.dum[cyc]) {
        renderDafDum(left, right, startIdx, sampleRate, dafGain * energyScale);
      }

      if (dafOn && !isHemistichBreath && dafGain > 0.001 && grid.tak[cyc]) {
        renderDafTak(left, right, startIdx, sampleRate, dafGain * 0.52 * energyScale, rng);
      }

      if (clapsOn && !isHemistichBreath && clapGain > 0.001 && grid.claps[cyc] && step >= 4) {
        renderGulfClap(left, right, startIdx, sampleRate, clapGain * energyScale, rng);
      }
    }

    const oudOn = sec ? sec.activeStems.oud : true;
    if (!isDramaticDrop && oudOn && !isHemistichBreath && oudGain > 0.001 && grid.oud[cyc]) {
      const phraseStep = Math.floor(step / 2) % pattern.length;
      const deg = pattern[phraseStep] >= 0 ? pattern[phraseStep] : 0;
      const oudFreq = rootFreq * scale[deg % scale.length];
      renderOudPluck(
        left,
        right,
        startIdx,
        oudFreq,
        Math.min(0.85, beatDur * 1.4),
        sampleRate,
        oudGain * energyScale,
        1.05,
        0.82,
        rng
      );
    }
  }

  // =========================================================================
  // TRACK 5 & 6: Warm Phase-Continuous Arabic Strings Pad & Deep Sub-Bass
  // =========================================================================
  const stringsGain = (mix.strings / 100) * 0.14;
  const bassGain = (mix.bass / 100) * 0.22;

  if (stringsGain > 0.001 || bassGain > 0.001) {
    let bassPhase = 0;
    let bassHarmPhase = 0;
    let strPhaseA = 0;
    let strPhaseB = 0;
    let strPhaseC = 0;

    let currBassFreq = rootFreq * 0.5;
    let currStrRoot = rootFreq * 2;
    let currStrFifth = rootFreq * 2 * scale[4];
    let currBassEnv = 1.0;
    let currStrEnv = 1.0;

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const bar = Math.floor(t / (beatDur * 4)) % 4;
      const rootMult = bar === 2 ? scale[3] : bar === 3 ? scale[4] : 1.0;

      // Smooth section envelope gating (prevents any clicks between Intro / Verse / Chorus / Outro)
      let targetBassEnv = 1.0;
      let targetStrEnv = 1.0;
      if (activeSections) {
        const curStep = Math.floor(t / stepDur);
        const secInfo = resolveSynthSectionAtStep(curStep, activeSections);
        if (secInfo) {
          const e = Math.max(0.35, Math.min(1.28, (secInfo.section.energy || 100) / 100));
          const drop =
            secInfo.isLastBar && secInfo.section.transitionOut === 'dramatic_pause' && curStep % 16 >= 14;
          targetBassEnv = !drop && secInfo.section.activeStems.bass ? e : 0;
          targetStrEnv = !drop && secInfo.section.activeStems.strings ? e : 0;
        }
      }
      currBassEnv += (targetBassEnv - currBassEnv) * 0.003;
      currStrEnv += (targetStrEnv - currStrEnv) * 0.002;

      // Smooth exponential glide prevents ANY bar-boundary clicks!
      const targetBass = rootFreq * 0.5 * rootMult;
      const targetStrRoot = rootFreq * 2 * (bar === 2 ? scale[2] : 1.0);
      const targetStrFifth = rootFreq * 2 * scale[4];

      currBassFreq += (targetBass - currBassFreq) * 0.0015;
      currStrRoot += (targetStrRoot - currStrRoot) * 0.0012;
      currStrFifth += (targetStrFifth - currStrFifth) * 0.0012;

      // Slow musical swell envelope
      const swell = 0.72 + 0.28 * Math.sin(TWO_PI * (t / (beatDur * 8)));

      if (bassGain > 0.001 && currBassEnv > 0.002) {
        bassPhase += (TWO_PI * currBassFreq) / sampleRate;
        bassHarmPhase += (TWO_PI * currBassFreq * 2) / sampleRate;
        if (bassPhase > TWO_PI) bassPhase -= TWO_PI;
        if (bassHarmPhase > TWO_PI) bassHarmPhase -= TWO_PI;
        const b =
          (0.85 * Math.sin(bassPhase) + 0.15 * Math.sin(bassHarmPhase)) * bassGain * swell * currBassEnv;
        left[i] += b;
        right[i] += b;
      }

      if (stringsGain > 0.001 && currStrEnv > 0.002) {
        strPhaseA += (TWO_PI * currStrRoot) / sampleRate;
        strPhaseB += (TWO_PI * currStrRoot * 1.003) / sampleRate; // Lush subtle stereo chorus detune
        strPhaseC += (TWO_PI * currStrFifth) / sampleRate;
        if (strPhaseA > TWO_PI) strPhaseA -= TWO_PI;
        if (strPhaseB > TWO_PI) strPhaseB -= TWO_PI;
        if (strPhaseC > TWO_PI) strPhaseC -= TWO_PI;

        const padL =
          (0.55 * Math.sin(strPhaseA) + 0.45 * Math.sin(strPhaseC)) * stringsGain * swell * currStrEnv;
        const padR =
          (0.55 * Math.sin(strPhaseB) + 0.45 * Math.sin(strPhaseC)) * stringsGain * swell * currStrEnv;
        left[i] += padL;
        right[i] += padR;
      }
    }
  }

  // =========================================================================
  // ARTIST VOCAL STUDIO CHAIN: HPF + Presence EQ + Compression + Bed Auto-Ducking + Optional Gulf Chorus
  // =========================================================================
  if (decodedVocal && mix.lead > 0.5) {
    const entrySec = Math.max(0.1, Math.min(4.0, Number(opts.vocalEntryDelaySec ?? 1.0)));
    const startIdx = Math.floor(entrySec * sampleRate);
    const maxLen = Math.min(decodedVocal.length, totalSamples - startIdx);
    if (maxLen > 0) {
      // 1. Copy & condition vocal stem (95 Hz high-pass + 2.8 kHz presence boost)
      const processedVocal = new Float32Array(maxLen);
      const hpRc = 1 / (TWO_PI * 95);
      const hpAlpha = hpRc / (hpRc + 1 / sampleRate);
      let hpPrevIn = 0;
      let hpPrevOut = 0;
      for (let i = 0; i < maxLen; i++) {
        const x = decodedVocal[i];
        const y = hpAlpha * (hpPrevOut + x - hpPrevIn);
        hpPrevIn = x;
        hpPrevOut = y;
        processedVocal[i] = y;
      }

      // Studio vocal presence boost (+3.2 dB at 2.8 kHz) so Arabic words cut through Daf & Oud cleanly
      const presenceCoeffs = makePeakingCoeffs(sampleRate, 2800, 1.1, 3.2);
      applyBiquadInPlace(processedVocal, presenceCoeffs);

      // Peak normalize + gentle soft-knee vocal compression for consistent studio presence
      let vPeak = 0.001;
      for (let i = 0; i < maxLen; i++) {
        const a = Math.abs(processedVocal[i]);
        if (a > vPeak) vPeak = a;
      }
      const normScale = 0.9 / vPeak;
      for (let i = 0; i < maxLen; i++) {
        let s = processedVocal[i] * normScale;
        const absS = Math.abs(s);
        if (absS > 0.42) {
          const excess = absS - 0.42;
          const compressed = 0.42 + excess / (1 + excess * 2.2);
          s = Math.sign(s) * compressed;
        }
        const fadeIn = i < 600 ? i / 600 : 1;
        const fadeOut = i > maxLen - 900 ? (maxLen - i) / 900 : 1;
        processedVocal[i] = s * fadeIn * fadeOut;
      }

      // 2. Smooth envelope follower to auto-duck the musical bed while the artist sings
      const vocalBalance = Math.max(20, Math.min(100, Number(opts.vocalBalance ?? 76)));
      const maxDuckDepth = 0.24 + (vocalBalance / 100) * 0.16; // ducks music 24%..40% during active vocals
      const vocalPresenceGain = (mix.lead / 100) * (0.76 + (vocalBalance / 100) * 0.42);
      const perfMode = opts.performanceType || 'solo';

      const attCoeff = Math.exp(-1 / (0.035 * sampleRate));
      const relCoeff = Math.exp(-1 / (0.22 * sampleRate));
      let env = 0;

      // Stereo Double Tracking / Doubling DSP micro-delays (18ms L / 29ms R) on solo voice
      // NOTE: This is a stereo doubling DSP effect — NOT genuine multi-singer group chorus.
      const delayL = Math.floor(0.018 * sampleRate);
      const delayR = Math.floor(0.029 * sampleRate);
      let doubleLpL = 0;
      let doubleLpR = 0;
      const doubleLpAlpha = 0.42;

      const enableDoubleTracking =
        perfMode === 'double_tracking' ||
        perfMode === 'stereo_doubling' ||
        perfMode === 'group' ||
        perfMode === 'chorus_response' ||
        (gulfChorusMode !== 'off' && gulfChorusLevel > 0.02);

      const chorusDelayL = Math.floor((gulfChorusMode === 'raddat' ? 0.048 : 0.021) * sampleRate);
      const chorusDelayR = Math.floor((gulfChorusMode === 'raddat' ? 0.072 : 0.034) * sampleRate);

      for (let i = 0; i < maxLen; i++) {
        const v = processedVocal[i];
        const absV = Math.abs(v);
        env = absV > env ? attCoeff * env + (1 - attCoeff) * absV : relCoeff * env + (1 - relCoeff) * absV;
        const activity = Math.min(1, env * 5.2);
        const bedGain = 1 - activity * maxDuckDepth;

        const outIdx = startIdx + i;
        left[outIdx] *= bedGain;
        right[outIdx] *= bedGain;

        let vL = v * vocalPresenceGain;
        let vR = v * vocalPresenceGain;

        if (enableDoubleTracking) {
          const phrasePos = ((i / sampleRate) % (beatDur * 8)) / (beatDur * 8);
          const baseDouble =
            perfMode === 'double_tracking' || perfMode === 'stereo_doubling' || perfMode === 'group'
              ? 0.34
              : perfMode === 'chorus_response'
              ? phrasePos > 0.45
                ? 0.32
                : 0.12
              : 0;
          const gulfChorusExtra =
            gulfChorusMode === 'off'
              ? 0
              : gulfChorusMode === 'raddat'
              ? (phrasePos > 0.48 ? 0.42 : 0.14) * gulfChorusLevel
              : gulfChorusMode === 'ardah_chant'
              ? 0.46 * gulfChorusLevel
              : 0.32 * gulfChorusLevel;
          const doublingWeight = Math.min(0.68, baseDouble + gulfChorusExtra);

          const effDelayL = gulfChorusMode !== 'off' ? chorusDelayL : delayL;
          const effDelayR = gulfChorusMode !== 'off' ? chorusDelayR : delayR;
          const rawL = i >= effDelayL ? processedVocal[i - effDelayL] : 0;
          const rawR = i >= effDelayR ? processedVocal[i - effDelayR] : 0;
          doubleLpL += doubleLpAlpha * (rawL - doubleLpL);
          doubleLpR += doubleLpAlpha * (rawR - doubleLpR);
          vL += doubleLpL * vocalPresenceGain * doublingWeight;
          vR += doubleLpR * vocalPresenceGain * doublingWeight;
        }

        left[outIdx] += vL;
        right[outIdx] += vR;
      }
    }
  }

  // =========================================================================
  // MASTER EFFECTS: Luxury Multi-Space Schroeder Reverb + Shimmer & Stereo/Ping-Pong Echo
  // =========================================================================
  const dryL = new Float32Array(left);
  const dryR = new Float32Array(right);

  const reverbWet = Math.min(0.54, Math.max(0, (Number(opts.reverb) || 0) / 195));
  const echoWet = Math.min(0.42, Math.max(0, (Number(opts.echo) || 0) / 250));
  const vocalSendBoost = Math.max(0.5, Math.min(1.5, (Number(opts.vocalFxSend ?? 115)) / 100));

  if (reverbWet > 0.005) {
    const space = opts.reverbType || 'hall';
    const decaySec = Math.max(0.6, Math.min(6.0, Number(opts.reverbDecaySec ?? 2.8)));
    const preDelayMs = Math.max(0, Math.min(120, Number(opts.reverbPreDelayMs ?? 36)));
    const dampingHz = Math.max(1400, Math.min(9000, Number(opts.reverbDampingHz ?? 4600)));
    const lowCutHz = Math.max(80, Math.min(500, Number(opts.reverbLowCutHz ?? 180)));
    const shimmerAmt = Math.max(0, Math.min(100, Number(opts.reverbShimmer ?? 20))) / 100;

    // 1. Pre-condition FX send with high-pass mud cut (keeps bass & Daf punchy)
    const sendL = new Float32Array(totalSamples);
    const sendR = new Float32Array(totalSamples);
    const hpRc = 1 / (TWO_PI * lowCutHz);
    const hpAlpha = hpRc / (hpRc + 1 / sampleRate);
    let hpPrevInL = 0, hpPrevOutL = 0, hpPrevInR = 0, hpPrevOutR = 0;
    const preDelaySamples = Math.floor((preDelayMs / 1000) * sampleRate);

    for (let i = 0; i < totalSamples; i++) {
      const srcIdx = i - preDelaySamples;
      const inL = srcIdx >= 0 ? dryL[srcIdx] * (0.85 + 0.15 * vocalSendBoost) : 0;
      const inR = srcIdx >= 0 ? dryR[srcIdx] * (0.85 + 0.15 * vocalSendBoost) : 0;
      const outHpL = hpAlpha * (hpPrevOutL + inL - hpPrevInL);
      hpPrevInL = inL;
      hpPrevOutL = outHpL;
      const outHpR = hpAlpha * (hpPrevOutR + inR - hpPrevInR);
      hpPrevInR = inR;
      hpPrevOutR = outHpR;
      sendL[i] = outHpL;
      sendR[i] = outHpR;
    }

    // 2. Space-specific size scaling & early reflection taps
    const spaceScale: Record<string, number> = {
      majlis: 0.62,
      plate: 0.78,
      hall: 1.0,
      arena: 1.24,
      desert_canyon: 1.42,
      cathedral: 1.36,
    };
    const sz = spaceScale[space] || 1.0;

    // 4 stereo-offset damped comb filters (mathematically guaranteed stable: feedback <= 0.89)
    const baseCombsSec = [0.0297, 0.0371, 0.0411, 0.0437];
    const dampCoeff = Math.exp((-TWO_PI * dampingHz) / sampleRate); // 0..1 (higher = darker)

    const combsL = baseCombsSec.map((sec) => {
      const len = Math.max(64, Math.floor(sec * sz * sampleRate));
      const fb = Math.min(0.89, Math.pow(0.001, (len / sampleRate) / decaySec));
      return { buf: new Float32Array(len), idx: 0, lp: 0, fb };
    });
    const combsR = baseCombsSec.map((sec, k) => {
      const stereoSpread = (k + 1) * 0.0007;
      const len = Math.max(64, Math.floor((sec * sz + stereoSpread) * sampleRate));
      const fb = Math.min(0.89, Math.pow(0.001, (len / sampleRate) / decaySec));
      return { buf: new Float32Array(len), idx: 0, lp: 0, fb };
    });

    // 2 cascaded Schroeder allpass diffusers per channel for silky density
    const apLensL = [Math.floor(0.0051 * sz * sampleRate), Math.floor(0.0126 * sz * sampleRate)];
    const apLensR = [Math.floor(0.0056 * sz * sampleRate), Math.floor(0.0132 * sz * sampleRate)];
    const allpassL = apLensL.map((len) => ({ buf: new Float32Array(Math.max(32, len)), idx: 0 }));
    const allpassR = apLensR.map((len) => ({ buf: new Float32Array(Math.max(32, len)), idx: 0 }));

    // Early reflections scaled by acoustic space
    const earlyTaps = [
      { d: Math.floor(0.017 * sz * sampleRate), g: 0.34 },
      { d: Math.floor(0.031 * sz * sampleRate), g: 0.25 },
      { d: Math.floor(0.053 * sz * sampleRate), g: 0.18 },
      { d: Math.floor(0.089 * sz * sampleRate), g: 0.12 },
    ];

    // Shimmer high-pass state
    let shimHpPrevInL = 0, shimHpPrevOutL = 0, shimHpPrevInR = 0, shimHpPrevOutR = 0;
    const shimHpRc = 1 / (TWO_PI * 1150);
    const shimHpAlpha = shimHpRc / (shimHpRc + 1 / sampleRate);

    for (let i = 0; i < totalSamples; i++) {
      const sL = sendL[i];
      const sR = sendR[i];
      const monoIn = (sL + sR) * 0.5;

      // Early reflections with stereo cross-diffusion
      let erL = 0;
      let erR = 0;
      for (let tIdx = 0; tIdx < earlyTaps.length; tIdx++) {
        const d = earlyTaps[tIdx].d;
        if (i >= d) {
          erL += (tIdx % 2 === 0 ? sendL[i - d] : sendR[i - d]) * earlyTaps[tIdx].g;
          erR += (tIdx % 2 === 0 ? sendR[i - d] : sendL[i - d]) * earlyTaps[tIdx].g;
        }
      }

      // Parallel damped comb network
      let cSumL = 0;
      let cSumR = 0;
      for (let c = 0; c < 4; c++) {
        const cbL = combsL[c];
        const yL = cbL.buf[cbL.idx];
        cbL.lp = yL * (1 - dampCoeff) + cbL.lp * dampCoeff;
        cbL.buf[cbL.idx] = monoIn + cbL.lp * cbL.fb;
        cbL.idx = (cbL.idx + 1) % cbL.buf.length;
        cSumL += yL;

        const cbR = combsR[c];
        const yR = cbR.buf[cbR.idx];
        cbR.lp = yR * (1 - dampCoeff) + cbR.lp * dampCoeff;
        cbR.buf[cbR.idx] = monoIn + cbR.lp * cbR.fb;
        cbR.idx = (cbR.idx + 1) % cbR.buf.length;
        cSumR += yR;
      }

      let lateL = cSumL * 0.25;
      let lateR = cSumR * 0.25;

      // 2-stage allpass diffusion
      for (let a = 0; a < 2; a++) {
        const apL = allpassL[a];
        const bufOutL = apL.buf[apL.idx];
        const vL = lateL + bufOutL * 0.5;
        apL.buf[apL.idx] = vL;
        lateL = bufOutL - vL * 0.5;
        apL.idx = (apL.idx + 1) % apL.buf.length;

        const apR = allpassR[a];
        const bufOutR = apR.buf[apR.idx];
        const vR = lateR + bufOutR * 0.5;
        apR.buf[apR.idx] = vR;
        lateR = bufOutR - vR * 0.5;
        apR.idx = (apR.idx + 1) % apR.buf.length;
      }

      let revL = erL * 0.42 + lateL * 0.78;
      let revR = erR * 0.42 + lateR * 0.78;

      // Optional Golden Shimmer (even-harmonic octave halo on upper reverb tail)
      if (shimmerAmt > 0.01) {
        const hpL = shimHpAlpha * (shimHpPrevOutL + lateL - shimHpPrevInL);
        shimHpPrevInL = lateL;
        shimHpPrevOutL = hpL;
        const hpR = shimHpAlpha * (shimHpPrevOutR + lateR - shimHpPrevInR);
        shimHpPrevInR = lateR;
        shimHpPrevOutR = hpR;

        // Even-harmonic shimmer exciter (2nd harmonic + gentle glow, DC-centered)
        const shimL = Math.tanh(hpL * 2.4 + 0.22 * hpL * hpL) - Math.tanh(hpL * 2.0);
        const shimR = Math.tanh(hpR * 2.4 + 0.22 * hpR * hpR) - Math.tanh(hpR * 2.0);
        revL += shimL * shimmerAmt * 0.65;
        revR += shimR * shimmerAmt * 0.65;
      }

      left[i] += revL * reverbWet;
      right[i] += revR * reverbWet;
    }
  }

  if (echoWet > 0.005) {
    const mode = opts.echoMode || 'ping_pong';
    const syncDiv = opts.echoSync || '3/16';
    const syncMult =
      syncDiv === '1/8' ? 0.5 : syncDiv === '1/4' ? 1.0 : syncDiv === '3/8' ? 1.5 : 0.75;
    const rawFb = Math.max(0, Math.min(72, Number(opts.echoFeedback ?? 32))) / 100;
    const toneHz = Math.max(1200, Math.min(7500, Number(opts.echoToneHz ?? 3400)));

    let delaySecL = Math.min(1.5, beatDur * syncMult);
    let delaySecR = delaySecL;
    let fb = Math.min(0.66, rawFb * 0.82);

    if (mode === 'stereo') {
      delaySecR = Math.min(1.6, delaySecL * 1.07);
      fb = Math.min(0.62, rawFb * 0.72);
    } else if (mode === 'slapback') {
      delaySecL = 0.095;
      delaySecR = 0.118;
      fb = Math.min(0.2, rawFb * 0.28);
    } else if (mode === 'tape_warm') {
      delaySecR = Math.min(1.6, delaySecL * 1.04);
      fb = Math.min(0.64, rawFb * 0.76);
    }

    const dLenL = Math.max(128, Math.floor(delaySecL * sampleRate));
    const dLenR = Math.max(128, Math.floor(delaySecR * sampleRate));
    const dBufL = new Float32Array(dLenL);
    const dBufR = new Float32Array(dLenR);
    let idxL = 0;
    let idxR = 0;

    const effTone = mode === 'tape_warm' ? Math.min(toneHz, 2600) : toneHz;
    const lpAlpha = Math.exp((-TWO_PI * effTone) / sampleRate);
    const hpRc = 1 / (TWO_PI * 230);
    const hpAlpha = hpRc / (hpRc + 1 / sampleRate);

    let lpStateL = 0, lpStateR = 0;
    let hpInL = 0, hpOutL = 0, hpInR = 0, hpOutR = 0;

    for (let i = 0; i < totalSamples; i++) {
      const inMono = (dryL[i] + dryR[i]) * 0.5 * (0.85 + 0.15 * vocalSendBoost);
      const inCleanL = hpAlpha * (hpOutL + dryL[i] - hpInL);
      hpInL = dryL[i];
      hpOutL = inCleanL;
      const inCleanR = hpAlpha * (hpOutR + dryR[i] - hpInR);
      hpInR = dryR[i];
      hpOutR = inCleanR;

      const tapL = dBufL[idxL];
      const tapR = dBufR[idxR];

      // Warm low-pass damping on delay repeats
      lpStateL = tapL * (1 - lpAlpha) + lpStateL * lpAlpha;
      lpStateR = tapR * (1 - lpAlpha) + lpStateR * lpAlpha;

      const outL = mode === 'tape_warm' ? Math.tanh(lpStateL * 1.35) * 0.85 : lpStateL;
      const outR = mode === 'tape_warm' ? Math.tanh(lpStateR * 1.35) * 0.85 : lpStateR;

      if (mode === 'ping_pong') {
        // Authentic ping-pong bounce: input -> L -> R -> L
        dBufL[idxL] = (inCleanL + inCleanR) * 0.5 + outR * fb;
        dBufR[idxR] = outL * Math.min(0.88, Math.max(0.58, fb + 0.25));
      } else if (mode === 'tape_warm') {
        dBufL[idxL] = inMono + outL * fb * 0.72 + outR * fb * 0.22;
        dBufR[idxR] = inMono + outR * fb * 0.72 + outL * fb * 0.22;
      } else {
        // Wide Stereo & Slapback
        dBufL[idxL] = inCleanL + outL * fb;
        dBufR[idxR] = inCleanR + outR * fb;
      }

      idxL = (idxL + 1) % dLenL;
      idxR = (idxR + 1) % dLenR;

      left[i] += outL * echoWet;
      right[i] += outR * echoWet;
    }
  }

  // =========================================================================
  // MASTER 3-BAND BIQUAD EQ (Low 120Hz, Mid 1200Hz, High 5500Hz)
  // =========================================================================
  const eqLow = Math.max(-12, Math.min(12, Number(opts.eqLowDb) || 0));
  const eqMid = Math.max(-12, Math.min(12, Number(opts.eqMidDb) || 0));
  const eqHigh = Math.max(-12, Math.min(12, Number(opts.eqHighDb) || 0));

  if (Math.abs(eqLow) > 0.1) {
    const c = makeLowShelfCoeffs(sampleRate, 120, eqLow);
    applyBiquadInPlace(left, c);
    applyBiquadInPlace(right, c);
  }
  if (Math.abs(eqMid) > 0.1) {
    const c = makePeakingCoeffs(sampleRate, 1200, 1.0, eqMid);
    applyBiquadInPlace(left, c);
    applyBiquadInPlace(right, c);
  }
  if (Math.abs(eqHigh) > 0.1) {
    const c = makeHighShelfCoeffs(sampleRate, 5500, eqHigh);
    applyBiquadInPlace(left, c);
    applyBiquadInPlace(right, c);
  }

  // =========================================================================
  // TRIM, M/S STEREO WIDTH, DC-BLOCKER, SMOOTH FADES & SOFT-LIMITER
  // =========================================================================
  const trimStartIdx = Math.max(
    0,
    Math.min(totalSamples - sampleRate, Math.floor((Number(opts.trimStartSec) || 0) * sampleRate))
  );
  const trimEndIdx =
    opts.trimEndSec && opts.trimEndSec > 0
      ? Math.max(trimStartIdx + sampleRate, Math.min(totalSamples, Math.floor(opts.trimEndSec * sampleRate)))
      : totalSamples;

  const outLen = trimEndIdx - trimStartIdx;
  const outL = new Float32Array(outLen);
  const outR = new Float32Array(outLen);

  const widthFactor = Math.max(0, Math.min(1.6, (Number(opts.stereoWidth ?? 75) / 100) * 1.25));
  const fadeInSamples = Math.min(Math.floor(outLen * 0.25), Math.floor((opts.fadeInSec ?? 0.45) * sampleRate));
  const fadeOutSamples = Math.min(Math.floor(outLen * 0.25), Math.floor((opts.fadeOutSec ?? 0.75) * sampleRate));

  let dcPrevInL = 0;
  let dcPrevOutL = 0;
  let dcPrevInR = 0;
  let dcPrevOutR = 0;
  let maxPeak = 0.001;

  for (let i = 0; i < outLen; i++) {
    const srcL = left[trimStartIdx + i];
    const srcR = right[trimStartIdx + i];

    // M/S stereo width adjustment
    const mid = (srcL + srcR) * 0.5;
    const side = (srcL - srcR) * 0.5 * widthFactor;
    let l = mid + side;
    let r = mid - side;

    // 1-pole DC blocker eliminates any sub-sonic offset
    const cleanL = l - dcPrevInL + 0.996 * dcPrevOutL;
    dcPrevInL = l;
    dcPrevOutL = cleanL;
    const cleanR = r - dcPrevInR + 0.996 * dcPrevOutR;
    dcPrevInR = r;
    dcPrevOutR = cleanR;

    // Smooth raised-cosine fade in & fade out
    let env = 1;
    if (fadeInSamples > 0 && i < fadeInSamples) {
      env *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeInSamples);
    }
    if (fadeOutSamples > 0 && i > outLen - fadeOutSamples) {
      env *= 0.5 - 0.5 * Math.cos((Math.PI * (outLen - i)) / fadeOutSamples);
    }

    const fl = Number.isFinite(cleanL) ? cleanL * env : 0;
    const fr = Number.isFinite(cleanR) ? cleanR * env : 0;
    outL[i] = fl;
    outR[i] = fr;
    maxPeak = Math.max(maxPeak, Math.abs(fl), Math.abs(fr));
  }

  // Gentle soft-saturation + -1.0 dBFS peak normalization (0.89)
  const norm = 0.89 / maxPeak;

  // Encode PCM WAV Buffer (16-bit or 24-bit Stereo)
  const bytesPerSample = opts.isMaster && opts.bitDepth === 24 ? 3 : 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = outLen * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // Linear PCM
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * blockAlign, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bytesPerSample * 8, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < outLen; i++) {
    const lSample = Math.tanh(outL[i] * norm * 1.05) * 0.94;
    const rSample = Math.tanh(outR[i] * norm * 1.05) * 0.94;

    for (const s of [lSample, rSample]) {
      const clamped = Math.max(-0.999, Math.min(0.999, s));
      if (bytesPerSample === 2) {
        buffer.writeInt16LE(Math.round(clamped * 32767), offset);
        offset += 2;
      } else {
        const val = Math.round(clamped * 8388607);
        buffer[offset] = val & 0xff;
        buffer[offset + 1] = (val >> 8) & 0xff;
        buffer[offset + 2] = (val >> 16) & 0xff;
        offset += 3;
      }
    }
  }

  return buffer;
}

export interface WavDiagnosticReport {
  validHeader: boolean;
  sampleRate: number;
  channels: number;
  bitDepth: number;
  durationSec: number;
  byteSize: number;
  peakDbfs: number;
  rmsDbfs: number;
  dcOffset: number;
  clippedSamples: number;
  nanSamples: number;
  passed: boolean;
  notesAr: string[];
}

export function analyzeWavBuffer(buffer: Buffer): WavDiagnosticReport {
  const validHeader =
    buffer.length >= 44 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WAVE';

  if (!validHeader) {
    return {
      validHeader: false,
      sampleRate: 0,
      channels: 0,
      bitDepth: 0,
      durationSec: 0,
      byteSize: buffer.length,
      peakDbfs: -Infinity,
      rmsDbfs: -Infinity,
      dcOffset: 0,
      clippedSamples: 0,
      nanSamples: 0,
      passed: false,
      notesAr: ['ترويسة ملف WAV غير صالحة'],
    };
  }

  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const bitDepth = buffer.readUInt16LE(34);
  const bytesPerSample = bitDepth / 8;
  const dataSize = buffer.readUInt32LE(40);
  const totalSamples = Math.floor(Math.min(dataSize, buffer.length - 44) / bytesPerSample);
  const durationSec = Math.round((totalSamples / Math.max(1, channels * sampleRate)) * 100) / 100;

  let peak = 0;
  let sumSq = 0;
  let sum = 0;
  let clippedSamples = 0;
  let nanSamples = 0;

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    let val = 0;
    if (bytesPerSample === 2) {
      val = buffer.readInt16LE(offset) / 32768;
    } else if (bytesPerSample === 3) {
      let raw = buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);
      if (raw & 0x800000) raw |= ~0xffffff;
      val = raw / 8388608;
    }
    offset += bytesPerSample;

    if (!Number.isFinite(val)) {
      nanSamples += 1;
      continue;
    }
    const abs = Math.abs(val);
    if (abs > peak) peak = abs;
    if (abs >= 0.999) clippedSamples += 1;
    sumSq += val * val;
    sum += val;
  }

  const rms = Math.sqrt(sumSq / Math.max(1, totalSamples));
  const dcOffset = Math.round((sum / Math.max(1, totalSamples)) * 100000) / 100000;
  const peakDbfs = peak > 0 ? Math.round(20 * Math.log10(peak) * 10) / 10 : -120;
  const rmsDbfs = rms > 0 ? Math.round(20 * Math.log10(rms) * 10) / 10 : -120;

  const notesAr: string[] = [];
  if (sampleRate >= 44100) notesAr.push(`دقة بث عالية ${sampleRate} Hz ستيريو خالية من التشويش`);
  if (clippedSamples === 0) notesAr.push('صفر عينات مقطوعة (No Clipping)');
  if (Math.abs(dcOffset) < 0.01) notesAr.push('اتزان إشارة نظيف بدون إزاحة تيار (Zero DC Offset)');

  const passed =
    validHeader &&
    sampleRate >= 44100 &&
    nanSamples === 0 &&
    clippedSamples === 0 &&
    Math.abs(dcOffset) < 0.02 &&
    peak > 0.25 &&
    peak < 0.995;

  return {
    validHeader,
    sampleRate,
    channels,
    bitDepth,
    durationSec,
    byteSize: buffer.length,
    peakDbfs,
    rmsDbfs,
    dcOffset,
    clippedSamples,
    nanSamples,
    passed,
    notesAr,
  };
}
