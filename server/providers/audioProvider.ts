import crypto from 'crypto';
import { AudioFormat, AudioProvider, PreviewVariant } from './types';
import { generateWaveformData } from './demoAudioSynth';
import { createPersistentSingletonStore } from '../services/persistentStore';

const audioSecretStore = createPersistentSingletonStore<{ signingSecret: string }>(
  'audio_signing_secret',
  { signingSecret: crypto.randomBytes(32).toString('hex') }
);

function getAudioSigningSecret(): string {
  if (process.env.AUDIO_SIGNING_SECRET && process.env.AUDIO_SIGNING_SECRET.length >= 16) {
    return process.env.AUDIO_SIGNING_SECRET;
  }
  return audioSecretStore.get().signingSecret;
}

export interface SignedTokenPayload {
  kind: 'preview' | 'master';
  projectId: string;
  userId: string;
  orderId?: string;
  variant: PreviewVariant;
  format: AudioFormat;
  audioSeed: string;
  maqam: string;
  bpm: number;
  regionalStyle: string;
  reverb: number;
  echo: number;
  stereoWidth: number;
  noMusic: boolean;
  vocalId?: string;
  vocalProfileId?: string;
  performanceType?: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
  vocalBalance?: number;
  assetId?: string;
  exp: number;
}

export function signAudioToken(payload: SignedTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAudioSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAudioToken(token: string): SignedTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getAudioSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedTokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export class BuiltInAudioProvider implements AudioProvider {
  createPreview(input: {
    projectId: string;
    userId: string;
    variant: PreviewVariant;
    audioSeed: string;
    maqam: string;
    bpm: number;
    regionalStyle: string;
    reverb: number;
    echo: number;
    stereoWidth: number;
    noMusic: boolean;
    vocalId?: string;
    vocalProfileId?: string;
    performanceType?: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
    vocalBalance?: number;
    durationSec?: number;
  }) {
    // Signed temporary preview URL valid for 30 minutes
    const expiresAt = Date.now() + 30 * 60 * 1000;
    const previewToken = signAudioToken({
      kind: 'preview',
      projectId: input.projectId,
      userId: input.userId,
      variant: input.variant,
      format: 'wav_16',
      audioSeed: input.audioSeed,
      maqam: input.maqam,
      bpm: input.bpm,
      regionalStyle: input.regionalStyle,
      reverb: input.reverb,
      echo: input.echo,
      stereoWidth: input.stereoWidth,
      noMusic: input.noMusic,
      vocalId: input.vocalId,
      vocalProfileId: input.vocalProfileId,
      performanceType: input.performanceType,
      vocalBalance: input.vocalBalance,
      exp: expiresAt,
    });

    return {
      previewToken,
      previewUrl: `/api/audio/preview/${encodeURIComponent(previewToken)}`,
      expiresAt,
      waveform: generateWaveformData(input.audioSeed, input.variant, 64),
      durationSec: input.durationSec || 18,
    };
  }

  createFinalMaster(input: {
    orderId: string;
    projectId: string;
    userId: string;
    variant: PreviewVariant;
    audioSeed: string;
    format: AudioFormat;
    maqam: string;
    bpm: number;
    regionalStyle: string;
    reverb: number;
    echo: number;
    stereoWidth: number;
    noMusic: boolean;
    vocalId?: string;
    vocalProfileId?: string;
    performanceType?: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
    vocalBalance?: number;
  }) {
    // Signed master download URL valid for 60 minutes (re-mintable anytime from Library for paid orders)
    const expiresAt = Date.now() + 60 * 60 * 1000;
    const downloadToken = signAudioToken({
      kind: 'master',
      orderId: input.orderId,
      projectId: input.projectId,
      userId: input.userId,
      variant: input.variant,
      format: input.format,
      audioSeed: input.audioSeed,
      maqam: input.maqam,
      bpm: input.bpm,
      regionalStyle: input.regionalStyle,
      reverb: input.reverb,
      echo: input.echo,
      stereoWidth: input.stereoWidth,
      noMusic: input.noMusic,
      vocalId: input.vocalId,
      vocalProfileId: input.vocalProfileId,
      performanceType: input.performanceType,
      vocalBalance: input.vocalBalance,
      exp: expiresAt,
    });

    return {
      downloadToken,
      downloadUrl: `/api/audio/download/${encodeURIComponent(downloadToken)}`,
      expiresAt,
      supportedFormats: [
        {
          format: 'wav_16' as AudioFormat,
          label: 'WAV 16-bit (44.1 kHz Stereo Master)',
          availableNow: true,
          noteAr: 'جاهز للتحميل المباشر — ماستر ستيريو غير مضغوط',
          noteEn: 'Ready for direct download — uncompressed stereo master',
        },
        {
          format: 'wav_24' as AudioFormat,
          label: 'WAV 24-bit (48 kHz Studio Master)',
          availableNow: true,
          noteAr: 'جاهز للتحميل المباشر — دقة استوديو عالية 24-bit',
          noteEn: 'Ready for direct download — 24-bit studio resolution',
        },
        {
          format: 'mp3_320' as AudioFormat,
          label: 'MP3 320 kbps',
          availableNow: false,
          noteAr: 'يتطلب تفعيل محول FFmpeg / خدمة معالجة الصوت الخارجية',
          noteEn: 'Requires external FFmpeg / audio transcoding pipeline',
        },
        {
          format: 'flac' as AudioFormat,
          label: 'FLAC Lossless',
          availableNow: false,
          noteAr: 'يتطلب تفعيل محول FFmpeg / خدمة معالجة الصوت الخارجية',
          noteEn: 'Requires external FFmpeg / audio transcoding pipeline',
        },
        {
          format: 'aac' as AudioFormat,
          label: 'AAC 256 kbps',
          availableNow: false,
          noteAr: 'يتطلب تفعيل محول FFmpeg / خدمة معالجة الصوت الخارجية',
          noteEn: 'Requires external FFmpeg / audio transcoding pipeline',
        },
      ],
    };
  }

  async convertFormat(buffer: Buffer, targetFormat: AudioFormat) {
    if (targetFormat === 'wav_16' || targetFormat === 'wav_24') {
      return { buffer, supported: true };
    }
    return {
      buffer,
      supported: false,
      reason: `Format ${targetFormat} requires an external FFmpeg transcoding worker and is not falsified in demo mode.`,
    };
  }

  normalizeAudio(samples: Float32Array, targetPeak = 0.88): Float32Array {
    let peak = 0.0001;
    for (let i = 0; i < samples.length; i++) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
    }
    const scale = targetPeak / peak;
    const out = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      out[i] = samples[i] * scale;
    }
    return out;
  }
}

export const audioProvider = new BuiltInAudioProvider();
