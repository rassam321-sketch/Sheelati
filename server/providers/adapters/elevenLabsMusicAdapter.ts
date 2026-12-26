import crypto from 'crypto';
import { getProviderParameterCapabilities } from '../../services/gulfStyleEngine';
import { getVoiceProfileById } from '../../services/voiceProfileEngine';
import { generateWaveformData } from '../demoAudioSynth';
import {
  AdapterGenerationInput,
  AdapterGenerationOutput,
  AudioGenerationError,
  MusicProviderAdapter,
  ProviderCapabilities,
} from './types';

/**
 * Official ElevenLabs Music API Adapter (`music_v2`) — Commercial Fallback 2.
 * Endpoint: POST https://api.elevenlabs.io/v1/music
 *
 * STRICT PAID-APPROVAL GATE:
 * Will NEVER invoke live paid ElevenLabs API unless BOTH:
 *   1. `ELEVENLABS_API_KEY` is configured on server, AND
 *   2. `ELEVENLABS_PAID_ENABLED=true` is explicitly enabled after user approval.
 */
export class ElevenLabsMusicAdapter implements MusicProviderAdapter {
  readonly id = 'elevenlabs_music';
  readonly name = 'ElevenLabs Music API (Fallback 2 · music_v2)';
  readonly mode = 'real_ai' as const;

  private activeControllers = new Map<string, AbortController>();

  isConfigured(): boolean {
    const key = process.env.ELEVENLABS_API_KEY;
    const paidApproved = process.env.ELEVENLABS_PAID_ENABLED === 'true';
    return Boolean(
      key && key.trim().length > 10 && !key.includes('MY_ELEVENLABS') && paidApproved
    );
  }

  getCapabilities(): ProviderCapabilities {
    return {
      providerId: this.id,
      name: this.name,
      mode: this.mode,
      priorityTier: 'fallback_2',
      isConfigured: this.isConfigured(),
      requiresPaidApproval: true,
      supportsTrueMelodicSinging: true,
      supportsArabicVocals: true,
      supportsCustomArabicLyrics: true,
      supportsGulfDialect: 'prompt_approximated',
      supportsSaudiShayla: 'prompt_approximated',
      supportsTraditionalPercussion: 'prompt_approximated',
      supportsSectionRegeneration: false,
      supportsSongExtension: false,
      supportsStemSeparation: false,
      supportsInstrumentalVersion: true,
      supportsVoiceConsistencyAcrossEdits: false,
      supportedStudios: ['shayla', 'song', 'zaffa'],
      maxPreviewDurationSec: 45,
      maxFullDurationSec: 600,
      outputMimeType: 'audio/mpeg',
      outputQualityLabel: '44.1 kHz Stereo MP3 (Commercial Licensed · up to 10 min)',
      estimatedCostPerPreviewUsd: 0.08,
      estimatedCostPerFullTrackUsd: 0.3,
      commercialLicensingSummaryAr:
        'حقوق تجارية واضحة في الخطط المدفوعة فقط (Starter فأعلى)، مبني على كتالوجات مرخصة (Merlin/Kobalt). الخطة المجانية غير تجارية.',
      commercialLicensingSummaryEn:
        'Commercial rights granted on paid tiers (Starter+); trained on licensed catalogs (Merlin/Kobalt). Free tier is strictly non-commercial.',
      officialDocsUrl: 'https://elevenlabs.io/docs/api-reference/music/compose',
      limitationsAr: [
        'يتطلب اشتراك ElevenLabs مدفوعاً ومفتاح ELEVENLABS_API_KEY وتفعيل ELEVENLABS_PAID_ENABLED=true.',
        'اللغات الغنائية المحسّنة رسمياً هي (الإنجليزية، الإسبانية، الألمانية، اليابانية)؛ النطق العربي والخليجي تقريبي ويُفضّل استخدامه كاحتياطي أو للنسخ الموسيقية (force_instrumental).',
        'التكلفة التقريبية ~$0.15 للدقيقة (~$0.08 لمعاينة 30ث · ~$0.45 لأغنية 3 دقائق).',
      ],
      limitationsEn: [
        'Requires a paid ElevenLabs API plan, ELEVENLABS_API_KEY, and explicit ELEVENLABS_PAID_ENABLED=true approval.',
        'Officially optimized vocal languages are en/es/de/ja; Arabic & Gulf dialect accuracy is approximate and best used as fallback or for licensed instrumentals.',
        'Estimated API cost ~$0.15/minute (~$0.08 per 30s preview).',
      ],
      parameterSupport: getProviderParameterCapabilities(this.id),
    };
  }

  async generateSinglePreview(input: AdapterGenerationInput): Promise<AdapterGenerationOutput> {
    if (!this.isConfigured()) {
      throw new AudioGenerationError(
        'PAID_APPROVAL_REQUIRED',
        'ELEVENLABS_PAID_APPROVAL_REQUIRED: مزود ElevenLabs Music الاحتياطي مغلق حالياً بانتظار ELEVENLABS_API_KEY وتفعيل ELEVENLABS_PAID_ENABLED=true بموافقتك.',
        false
      );
    }

    const voice = getVoiceProfileById(input.params.vocalProfileId);
    const providerJobRef = `el_${input.jobId}_${input.variant}_${crypto.randomBytes(3).toString('hex')}`;
    const controller = new AbortController();
    this.activeControllers.set(providerJobRef, controller);
    if (input.signal) {
      input.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    const instrumentalOnly = Boolean(input.params.instrumentalOnly);
    const lengthMs = Math.max(15000, Math.min(600000, Math.round((input.durationSec || 45) * 1000)));
    const prompt = [
      input.direction.providerPromptEn,
      instrumentalOnly
        ? 'Purely instrumental Saudi/Gulf musical arrangement with zero vocals.'
        : `Vocal character: ${voice.providerVoiceMapping.elevenlabs_music.promptDescriptorEn}.\nArabic lyrics to sing verbatim:\n${input.formattedLyrics}`,
    ].join('\n\n');

    try {
      const response = await fetch('https://api.elevenlabs.io/v1/music', {
        method: 'POST',
        headers: {
          'xi-api-key': process.env.ELEVENLABS_API_KEY!,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          prompt,
          music_length_ms: lengthMs,
          force_instrumental: instrumentalOnly,
          model_id: 'music_v2',
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new AudioGenerationError(
          'PROVIDER_FAILED',
          `ELEVENLABS_API_ERROR_${response.status}: ${errText.slice(0, 220)}`,
          response.status >= 500 || response.status === 429
        );
      }

      const arrayBuf = await response.arrayBuffer();
      const audioBuffer = Buffer.from(arrayBuf);
      const audioSeed = `${input.params.projectId}_el_${input.variant}_${Date.now()}`;

      return {
        buffer: audioBuffer,
        mimeType: 'audio/mpeg',
        extension: 'mp3',
        durationSec: Math.round(lengthMs / 1000),
        waveform: generateWaveformData(audioSeed, input.variant, 64),
        audioSeed,
        providerJobRef,
        estimatedCostUsd: Number(((lengthMs / 60000) * 0.15).toFixed(4)),
        hasArtistVocal: !instrumentalOnly,
        isTrueSinging: !instrumentalOnly,
        generationMode: instrumentalOnly ? 'instrumental_preview' : 'melodic_singing',
        canonicalClassification: instrumentalOnly ? 'instrumental_only' : 'true_melodic_singing',
        vocalEffectLabel: 'none',
        lyricsPreservedChars: input.formattedLyrics.trim().length,
        lyricsTruncated: false,
      };
    } finally {
      this.activeControllers.delete(providerJobRef);
    }
  }

  async cancelRequest(providerJobRef: string): Promise<boolean> {
    const ctrl = this.activeControllers.get(providerJobRef);
    if (ctrl) {
      ctrl.abort();
      this.activeControllers.delete(providerJobRef);
      return true;
    }
    return false;
  }
}
