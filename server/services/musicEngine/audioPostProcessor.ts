import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { AceStepPostProcessingOptions, AudioPostProcessingReport } from './types';

const execFileAsync = promisify(execFile);

export const DEFAULT_POST_PROCESSING_OPTIONS: AceStepPostProcessingOptions = {
  enabled: false,
  normalizeLoudness: true,
  trimSilence: false,
  vocalMusicBalance: 'balanced',
  enhanceClarity: true,
  reduceNoise: false,
  exportFormat: 'mp3',
};

export function normalizePostProcessingOptions(
  raw?: Partial<AceStepPostProcessingOptions>
): AceStepPostProcessingOptions {
  if (!raw) return { ...DEFAULT_POST_PROCESSING_OPTIONS };
  return {
    enabled: Boolean(raw.enabled),
    normalizeLoudness: raw.normalizeLoudness !== false,
    trimSilence: Boolean(raw.trimSilence),
    vocalMusicBalance:
      raw.vocalMusicBalance === 'vocal_forward' || raw.vocalMusicBalance === 'warm_music'
        ? raw.vocalMusicBalance
        : 'balanced',
    enhanceClarity: raw.enhanceClarity !== false,
    reduceNoise: Boolean(raw.reduceNoise),
    exportFormat: raw.exportFormat === 'wav' ? 'wav' : 'mp3',
  };
}

let cachedFfmpegAvailable: boolean | null = null;

export async function isFfmpegAvailable(): Promise<boolean> {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 3000 });
    cachedFfmpegAvailable = true;
  } catch {
    cachedFfmpegAvailable = false;
  }
  return cachedFfmpegAvailable;
}

/**
 * Verifies genuine binary audio magic headers (WAV RIFF, MP3 ID3 / MPEG frame sync, FLAC, OGG).
 * Rejects empty buffers, HTML error pages, or JSON blobs disguised as audio.
 */
export function verifyRealAudioBuffer(
  buffer: Buffer,
  expectedFormatHint?: string
): {
  valid: boolean;
  detectedFormat: 'mp3' | 'wav' | 'flac' | 'ogg' | 'unknown';
  mimeType: 'audio/mpeg' | 'audio/wav';
  extension: 'mp3' | 'wav';
  reason?: string;
} {
  if (!Buffer.isBuffer(buffer) || buffer.length < 128) {
    return {
      valid: false,
      detectedFormat: 'unknown',
      mimeType: 'audio/mpeg',
      extension: 'mp3',
      reason: 'الملف الصوتي المستلم فارغ أو أصغر من الحد الأدنى الصالح.',
    };
  }

  // Reject HTML / JSON text responses mistakenly returned with 200 OK
  const headText = buffer.subarray(0, 32).toString('utf8').trimStart();
  if (headText.startsWith('{') || headText.startsWith('[') || headText.startsWith('<!DOCTYPE') || headText.startsWith('<html')) {
    return {
      valid: false,
      detectedFormat: 'unknown',
      mimeType: 'audio/mpeg',
      extension: 'mp3',
      reason: 'استجابة الخادم نصية وليست ملفاً صوتياً حقيقياً.',
    };
  }

  // WAV: "RIFF" .... "WAVE"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return { valid: true, detectedFormat: 'wav', mimeType: 'audio/wav', extension: 'wav' };
  }

  // MP3: "ID3" tag OR MPEG audio frame sync (0xFF 0xE0..0xFF)
  const isId3 = buffer.subarray(0, 3).toString('ascii') === 'ID3';
  const isMpegSync = buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
  if (isId3 || isMpegSync) {
    return { valid: true, detectedFormat: 'mp3', mimeType: 'audio/mpeg', extension: 'mp3' };
  }

  // FLAC: "fLaC"
  if (buffer.subarray(0, 4).toString('ascii') === 'fLaC') {
    return { valid: true, detectedFormat: 'flac', mimeType: 'audio/wav', extension: 'wav' };
  }

  // OGG: "OggS"
  if (buffer.subarray(0, 4).toString('ascii') === 'OggS') {
    return { valid: true, detectedFormat: 'ogg', mimeType: 'audio/mpeg', extension: 'mp3' };
  }

  return {
    valid: false,
    detectedFormat: 'unknown',
    mimeType: expectedFormatHint === 'wav' ? 'audio/wav' : 'audio/mpeg',
    extension: expectedFormatHint === 'wav' ? 'wav' : 'mp3',
    reason: 'ترويسة الملف الثنائي لا تطابق صيغة صوتية معتمدة (WAV/MP3/FLAC).',
  };
}

/**
 * Optional genuine post-processing pipeline using FFmpeg (via safe execFile, zero shell interpolation).
 * Strictly operates ONLY on real audio returned by ACE-Step 1.5 — never synthesizes or fakes audio.
 */
export async function applyOptionalAudioPostProcessing(input: {
  buffer: Buffer;
  inputFormat: 'mp3' | 'wav' | 'flac' | 'ogg';
  options: AceStepPostProcessingOptions;
}): Promise<{
  buffer: Buffer;
  mimeType: 'audio/mpeg' | 'audio/wav';
  extension: 'mp3' | 'wav';
  report: AudioPostProcessingReport;
}> {
  const startedAt = Date.now();
  const targetExt: 'mp3' | 'wav' = input.options.exportFormat === 'wav' ? 'wav' : 'mp3';
  const targetMime: 'audio/mpeg' | 'audio/wav' = targetExt === 'wav' ? 'audio/wav' : 'audio/mpeg';

  const fallbackExt: 'mp3' | 'wav' = input.inputFormat === 'wav' ? 'wav' : 'mp3';
  const fallbackMime: 'audio/mpeg' | 'audio/wav' = fallbackExt === 'wav' ? 'audio/wav' : 'audio/mpeg';

  if (!input.options.enabled && (input.inputFormat === 'mp3' || input.inputFormat === 'wav')) {
    return {
      buffer: input.buffer,
      mimeType: fallbackMime,
      extension: fallbackExt,
      report: {
        applied: false,
        processor: 'none',
        operationsApplied: [],
        operationsSkipped: ['post_processing_disabled_by_user'],
        inputFormat: input.inputFormat,
        outputFormat: fallbackExt,
        inputBytes: input.buffer.length,
        outputBytes: input.buffer.length,
        durationMs: Date.now() - startedAt,
      },
    };
  }

  const ffmpegReady = await isFfmpegAvailable();
  if (!ffmpegReady) {
    return {
      buffer: input.buffer,
      mimeType: fallbackMime,
      extension: fallbackExt,
      report: {
        applied: false,
        processor: 'none',
        operationsApplied: [],
        operationsSkipped: ['ffmpeg_unavailable_kept_original_real_audio'],
        inputFormat: input.inputFormat,
        outputFormat: fallbackExt,
        inputBytes: input.buffer.length,
        outputBytes: input.buffer.length,
        durationMs: Date.now() - startedAt,
      },
    };
  }

  const filters: string[] = [];
  const operationsApplied: string[] = [];
  const operationsSkipped: string[] = [];

  if (input.options.enabled) {
    if (input.options.reduceNoise) {
      filters.push('highpass=f=65', 'afftdn=nf=-25');
      operationsApplied.push('noise_reduction');
    }
    if (input.options.vocalMusicBalance === 'vocal_forward') {
      filters.push('equalizer=f=2600:width_type=o:width=1.4:g=2.5', 'equalizer=f=320:width_type=o:width=1.2:g=-1.2');
      operationsApplied.push('vocal_forward_balance');
    } else if (input.options.vocalMusicBalance === 'warm_music') {
      filters.push('equalizer=f=180:width_type=o:width=1.2:g=1.8', 'equalizer=f=3500:width_type=o:width=1.4:g=1.0');
      operationsApplied.push('warm_music_balance');
    }
    if (input.options.enhanceClarity) {
      filters.push('treble=g=1.8:f=5500');
      operationsApplied.push('clarity_presence_boost');
    }
    if (input.options.trimSilence) {
      filters.push('silenceremove=start_periods=1:start_duration=0.15:start_threshold=-45dB:detection=peak');
      operationsApplied.push('trim_leading_silence');
    }
    if (input.options.normalizeLoudness) {
      filters.push('loudnorm=I=-14:TP=-1.5:LRA=11');
      operationsApplied.push('loudness_normalization_lufs14');
    }
  }

  if (targetExt !== input.inputFormat) {
    operationsApplied.push(`transcode_${input.inputFormat}_to_${targetExt}`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sheelati-acestep-'));
  const token = crypto.randomBytes(6).toString('hex');
  const inPath = path.join(tmpDir, `in_${token}.${input.inputFormat}`);
  const outPath = path.join(tmpDir, `out_${token}.${targetExt}`);

  try {
    fs.writeFileSync(inPath, input.buffer, { mode: 0o600 });

    const args: string[] = ['-y', '-v', 'error', '-i', inPath];
    if (filters.length > 0) {
      args.push('-af', filters.join(','));
    }
    if (targetExt === 'mp3') {
      args.push('-codec:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100');
    } else {
      args.push('-codec:a', 'pcm_s16le', '-ar', '44100', '-ac', '2');
    }
    args.push(outPath);

    await execFileAsync('ffmpeg', args, { timeout: 45_000, maxBuffer: 4 * 1024 * 1024 });

    const processed = fs.readFileSync(outPath);
    const verified = verifyRealAudioBuffer(processed, targetExt);
    if (!verified.valid) {
      throw new Error('FFmpeg output failed audio header verification.');
    }

    return {
      buffer: processed,
      mimeType: targetMime,
      extension: targetExt,
      report: {
        applied: operationsApplied.length > 0,
        processor: 'ffmpeg',
        operationsApplied,
        operationsSkipped,
        inputFormat: input.inputFormat,
        outputFormat: targetExt,
        inputBytes: input.buffer.length,
        outputBytes: processed.length,
        durationMs: Date.now() - startedAt,
      },
    };
  } catch (err) {
    operationsSkipped.push(
      `ffmpeg_fallback_kept_original: ${err instanceof Error ? err.message.slice(0, 120) : 'error'}`
    );
    return {
      buffer: input.buffer,
      mimeType: fallbackMime,
      extension: fallbackExt,
      report: {
        applied: false,
        processor: 'none',
        operationsApplied: [],
        operationsSkipped,
        inputFormat: input.inputFormat,
        outputFormat: fallbackExt,
        inputBytes: input.buffer.length,
        outputBytes: input.buffer.length,
        durationMs: Date.now() - startedAt,
      },
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  }
}
