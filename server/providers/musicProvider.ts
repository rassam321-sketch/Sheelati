import crypto from 'crypto';
import {
  AudioFormat,
  GeneratedPreviewResult,
  GenerationJobResult,
  MusicProvider,
  PreviewVariant,
  ShaylaGenerationParams,
} from './types';
import { audioProvider } from './audioProvider';
import { synthesizeShaylaWav } from './demoAudioSynth';
import { getOrSynthesizeVocalStem, isGeminiConfigured } from '../services/geminiService';

const jobRegistry = new Map<string, GenerationJobResult>();

const VARIANT_META: Record<
  PreviewVariant,
  {
    labelAr: string;
    labelEn: string;
    descAr: string;
    descEn: string;
  }
> = {
  A: {
    labelAr: 'النسخة أ — شيلة سعودية تراثية',
    labelEn: 'Preview A — Traditional Saudi Shayla',
    descAr: 'توزيع نجدي أصيل بإيقاع السامري والدف والصفقة مع حضور واضح لصوت المنشد والعود التراثي.',
    descEn: 'Authentic Najdi arrangement featuring Samri percussion, claps, resonant Oud, and lead artist vocals.',
  },
  B: {
    labelAr: 'النسخة ب — توزيع خليجي حديث احترافي',
    labelEn: 'Preview B — Modern Professional Gulf Arrangement',
    descAr: 'مكساج خليجي معاصر يجمع بين صوت المنشد والمقام الأصيل والوتريات الدافئة والبيس المتوازن بعمق استوديو فاخر.',
    descEn: 'Contemporary Gulf studio mix blending lead vocals and traditional Maqam with lush strings and bass.',
  },
  C: {
    labelAr: 'النسخة ج — توزيع حماسي قوي وملحمي',
    labelEn: 'Preview C — Powerful & Energetic Arrangement',
    descAr: 'إيقاع عرضة وحماس متصاعد مع صوت المنشد وكورال جماعي متجاوب وضربات إيقاعية عالية الطاقة للمناسبات الكبرى.',
    descEn: 'High-energy Ardah pulse with lead vocalist, responsive group chorus, and commanding rhythmic dynamics.',
  },
};

export class DemoMusicProvider implements MusicProvider {
  readonly id = 'sheelati_demo_synth';
  readonly name = 'Sheelati Gulf Maqam + Gemini Vocal Studio';
  readonly mode = 'demo' as const;
  readonly isConfigured = true;

  private async prepareVocalForParams(params: ShaylaGenerationParams): Promise<{
    vocalId?: string;
    durationSec?: number;
  }> {
    if (!isGeminiConfigured() || !params.lyrics?.trim()) {
      return {};
    }
    try {
      const entry = await getOrSynthesizeVocalStem({
        lyrics: params.lyrics,
        voiceProfileId: params.vocalProfileId || 'male_deep_powerful',
        dialect: params.dialect,
        mood: params.mood,
        regionalStyle: params.regionalStyle,
      });
      const adaptedDur = Math.max(18, Math.min(60, Math.ceil(entry.durationSec + 2.8)));
      return { vocalId: entry.vocalId, durationSec: adaptedDur };
    } catch (err) {
      console.warn(
        'Artist vocal synthesis fallback to instrumental:',
        err instanceof Error ? err.message : err
      );
      return {};
    }
  }

  async generatePreviews(params: ShaylaGenerationParams): Promise<GenerationJobResult> {
    const jobId = `job_${crypto.randomBytes(6).toString('hex')}`;
    const baseSeed = `${params.projectId}_${params.maqam}_${params.regionalStyle}_${Date.now()}`;
    const noMusic = params.category === 'no_music';
    const variants: PreviewVariant[] = ['A', 'B', 'C'];

    // Synthesize the artist's Arabic vocal performance once and attach to all 3 arrangement previews
    const { vocalId, durationSec } = await this.prepareVocalForParams(params);
    const vocalBalance = params.production?.vocalBalance ?? 76;
    const perfBase = params.performanceType || 'solo';

    const previews: GeneratedPreviewResult[] = variants.map((variant) => {
      const audioSeed = `${baseSeed}_${variant}`;
      const effectivePerf =
        variant === 'C' && perfBase === 'solo' ? 'stereo_doubling' : perfBase;
      const previewAudio = audioProvider.createPreview({
        projectId: params.projectId,
        userId: params.userId,
        variant,
        audioSeed,
        maqam: params.maqam,
        bpm: params.bpm,
        regionalStyle: params.regionalStyle,
        reverb: params.production?.reverb ?? 42,
        echo: params.production?.echo ?? 26,
        stereoWidth: params.production?.stereoWidth ?? 75,
        noMusic,
        vocalId,
        vocalProfileId: params.vocalProfileId || 'male_deep_powerful',
        performanceType: effectivePerf,
        vocalBalance,
        durationSec,
      });

      const meta = VARIANT_META[variant];
      return {
        variant,
        labelAr: meta.labelAr,
        labelEn: meta.labelEn,
        styleDescriptionAr: meta.descAr,
        styleDescriptionEn: meta.descEn,
        durationSec: previewAudio.durationSec,
        waveform: previewAudio.waveform,
        previewToken: previewAudio.previewToken,
        previewUrl: previewAudio.previewUrl,
        expiresAt: previewAudio.expiresAt,
        audioSeed,
        providerMode: 'demo',
        bpm: params.bpm + (variant === 'C' ? 10 : variant === 'B' ? 4 : 0),
        maqam: params.maqam,
        vocalId,
        vocalProfileId: params.vocalProfileId || 'male_deep_powerful',
        hasArtistVocal: Boolean(vocalId),
      };
    });

    const result: GenerationJobResult = {
      jobId,
      status: 'completed',
      providerName: this.name,
      providerMode: 'demo',
      previews,
      aiPromptUsed:
        params.aiDirectionPrompt ||
        `Saudi Shayla | Category: ${params.category} | Regional: ${params.regionalStyle} | Maqam: ${params.maqam} | Mood: ${params.mood} | BPM: ${params.bpm}`,
      createdAt: new Date().toISOString(),
    };

    jobRegistry.set(jobId, result);
    return result;
  }

  async getGenerationStatus(jobId: string) {
    const existing = jobRegistry.get(jobId);
    return {
      jobId,
      status: existing?.status ?? 'failed',
    };
  }

  async retrieveAudio(params: {
    audioSeed: string;
    variant: PreviewVariant;
    isMaster: boolean;
    format: AudioFormat;
    maqam: string;
    bpm: number;
    regionalStyle: string;
    reverb: number;
    echo: number;
    stereoWidth: number;
    noMusic?: boolean;
    vocalWavBuffer?: Buffer;
    performanceType?: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
    vocalBalance?: number;
  }) {
    if (params.format !== 'wav_16' && params.format !== 'wav_24') {
      return {
        buffer: Buffer.alloc(0),
        mimeType: 'application/octet-stream',
        extension: 'bin',
        actuallySupported: false,
      };
    }

    const wav = synthesizeShaylaWav({
      audioSeed: params.audioSeed,
      variant: params.variant,
      maqam: params.maqam,
      bpm: params.bpm,
      exactBpm: true,
      regionalStyle: params.regionalStyle,
      isMaster: params.isMaster,
      bitDepth: params.format === 'wav_24' ? 24 : 16,
      reverb: params.reverb,
      echo: params.echo,
      stereoWidth: params.stereoWidth,
      noMusic: params.noMusic,
      vocalWavBuffer: params.vocalWavBuffer,
      performanceType: params.performanceType,
      vocalBalance: params.vocalBalance,
    });

    return {
      buffer: wav,
      mimeType: 'audio/wav',
      extension: 'wav',
      actuallySupported: true,
    };
  }

  async regeneratePreview(
    params: ShaylaGenerationParams,
    variant: PreviewVariant
  ): Promise<GeneratedPreviewResult> {
    const audioSeed = `${params.projectId}_regen_${variant}_${crypto.randomBytes(4).toString('hex')}`;
    const noMusic = params.category === 'no_music';
    const { vocalId, durationSec } = await this.prepareVocalForParams(params);
    const vocalBalance = params.production?.vocalBalance ?? 76;
    const perfBase = params.performanceType || 'solo';
    const effectivePerf = variant === 'C' && perfBase === 'solo' ? 'chorus_response' : perfBase;

    const previewAudio = audioProvider.createPreview({
      projectId: params.projectId,
      userId: params.userId,
      variant,
      audioSeed,
      maqam: params.maqam,
      bpm: params.bpm,
      regionalStyle: params.regionalStyle,
      reverb: params.production?.reverb ?? 42,
      echo: params.production?.echo ?? 26,
      stereoWidth: params.production?.stereoWidth ?? 75,
      noMusic,
      vocalId,
      vocalProfileId: params.vocalProfileId || 'male_deep_powerful',
      performanceType: effectivePerf,
      vocalBalance,
      durationSec,
    });

    const meta = VARIANT_META[variant];
    return {
      variant,
      labelAr: meta.labelAr,
      labelEn: meta.labelEn,
      styleDescriptionAr: meta.descAr,
      styleDescriptionEn: meta.descEn,
      durationSec: previewAudio.durationSec,
      waveform: previewAudio.waveform,
      previewToken: previewAudio.previewToken,
      previewUrl: previewAudio.previewUrl,
      expiresAt: previewAudio.expiresAt,
      audioSeed,
      providerMode: 'demo',
      bpm: params.bpm + (variant === 'C' ? 14 : variant === 'A' ? -6 : 4),
      maqam: params.maqam,
      vocalId,
      vocalProfileId: params.vocalProfileId || 'male_deep_powerful',
      hasArtistVocal: Boolean(vocalId),
    };
  }

  async cancelGeneration(jobId: string) {
    const existing = jobRegistry.get(jobId);
    if (existing) {
      existing.status = 'cancelled';
      jobRegistry.set(jobId, existing);
      return { cancelled: true };
    }
    return { cancelled: false };
  }
}

/**
 * Pluggable External Music Generation Adapter scaffold.
 * Never invents fake endpoints or pretends to succeed when unconfigured.
 */
export function getActiveMusicProvider(): MusicProvider {
  return new DemoMusicProvider();
}
