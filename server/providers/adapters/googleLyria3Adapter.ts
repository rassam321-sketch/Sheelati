import { GoogleGenAI } from '@google/genai';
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
 * Official Google Lyria 3.5 / Lyria 3 Pro Fallback Adapter via @google/genai Interactions API (`v1beta`).
 * Models:
 *   - lyria-3-clip-preview: 30-second stereo MP3 preview clip (~$0.04/clip)
 *   - lyria-3.5: Full-length stereo MP3 song up to ~3 min (also supports image-to-music)
 *
 * STRICT PAID-APPROVAL GATE:
 * Will NEVER invoke any paid Lyria API unless:
 *   1. GEMINI_API_KEY is configured with a paid-tier key, AND
 *   2. LYRIA_PAID_ENABLED=true is explicitly set after user approval.
 */
export class GoogleLyria3Adapter implements MusicProviderAdapter {
  readonly id = 'google_lyria_3';
  readonly name = 'Google Lyria 3.5 / 3 Pro (Fallback 1 Gemini Music API)';
  readonly mode = 'real_ai' as const;

  private activeControllers = new Map<string, AbortController>();
  private betaClient: GoogleGenAI | null = null;

  isConfigured(): boolean {
    const key = process.env.GEMINI_API_KEY;
    const paidApproved = process.env.LYRIA_PAID_ENABLED === 'true';
    return Boolean(key && key.trim().length > 10 && key !== 'MY_GEMINI_API_KEY' && paidApproved);
  }

  private getBetaClient(): GoogleGenAI {
    if (!this.betaClient) {
      this.betaClient = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY!,
        apiVersion: 'v1beta',
        httpOptions: {
          timeout: 300_000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
    }
    return this.betaClient;
  }

  getCapabilities(): ProviderCapabilities {
    return {
      providerId: this.id,
      name: this.name,
      mode: this.mode,
      priorityTier: 'fallback_1',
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
      maxPreviewDurationSec: 30,
      maxFullDurationSec: 180,
      outputMimeType: 'audio/mpeg',
      outputQualityLabel: '48 kHz Stereo MP3 · up to 3 min (SynthID)',
      estimatedCostPerPreviewUsd: 0.04,
      estimatedCostPerFullTrackUsd: 0.12,
      commercialLicensingSummaryAr:
        'مسموح بالاستخدام التجاري عبر خطة Gemini API / Google Cloud المدفوعة مع علامة SynthID المائية، وخاضع لسياسة منع تقليد الفنانين الحقيقيين.',
      commercialLicensingSummaryEn:
        'Commercial SaaS use permitted under Google Gemini API / Cloud paid terms with SynthID watermarking; artist impersonation prohibited.',
      officialDocsUrl: 'https://ai.google.dev/gemini-api/docs/music-generation',
      limitationsAr: [
        'يتطلب مفتاح Gemini API مدفوعاً وتفعيل LYRIA_PAID_ENABLED=true بموافقة صريحة (~$0.04 لمقطع 30ث).',
        'توليد أحادي الجولة فقط — لا يدعم تعديل مقطع محدد أو التمديد متعدد الجولات (متاح في Lyria 4).',
        'اللهجة الخليجية والمقامات ربع التون تُوجّه نصياً ولا يوجد تثبيت Voice ID صارم بين الجلسات.',
      ],
      limitationsEn: [
        'Requires a paid Gemini API key & explicit LYRIA_PAID_ENABLED=true approval (~$0.04 per 30s clip).',
        'Single-turn generation only — no multi-turn section inpainting or song extension (use Lyria 4).',
        'Gulf dialect and microtonal Arabic Maqams are prompt-approximated.',
      ],
      parameterSupport: getProviderParameterCapabilities(this.id),
    };
  }

  async generateSinglePreview(input: AdapterGenerationInput): Promise<AdapterGenerationOutput> {
    if (!this.isConfigured()) {
      throw new AudioGenerationError(
        'PAID_APPROVAL_REQUIRED',
        'LYRIA_PAID_APPROVAL_REQUIRED: المزود الاحتياطي Google Lyria 3.5 / 3 Pro غير مفعّل بعد. يتطلب مفتاحاً مدفوعاً وتفعيل LYRIA_PAID_ENABLED=true بموافقتك.',
        false
      );
    }

    const voice = getVoiceProfileById(input.params.vocalProfileId);
    const providerJobRef = `lyria35_${input.jobId}_${input.variant}_${crypto.randomBytes(3).toString('hex')}`;
    const controller = new AbortController();
    this.activeControllers.set(providerJobRef, controller);
    if (input.signal) {
      input.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    const modelName = input.durationSec > 35 ? 'lyria-3.5' : 'lyria-3-clip-preview';
    const instrumentalOnly = Boolean(input.params.instrumentalOnly);
    const fullPrompt = [
      input.direction.providerPromptEn,
      instrumentalOnly
        ? 'Purely instrumental track with ZERO singing or vocals.'
        : `True melodic singing vocalist: ${voice.providerVoiceMapping.google_lyria_3.promptDescriptorEn}.\nSing ONLY these exact Arabic lyrics verbatim:\n${input.formattedLyrics}`,
    ].join('\n\n');

    try {
      const client = this.getBetaClient();
      const interaction = (await (
        client as unknown as {
          interactions: {
            create: (body: Record<string, unknown>) => Promise<{
              id?: string;
              status?: string;
              output_audio?: { data?: string; mime_type?: string };
              output_text?: string;
            }>;
          };
        }
      ).interactions.create({
        model: modelName,
        input: fullPrompt,
        store: false,
      })) as {
        id?: string;
        status?: string;
        output_audio?: { data?: string; mime_type?: string };
        output_text?: string;
      };

      if (controller.signal.aborted) {
        throw new AudioGenerationError('GENERATION_CANCELLED', 'تم إلغاء التوليد.', false);
      }

      const generatedAudio = interaction.output_audio;
      if (!generatedAudio?.data) {
        throw new AudioGenerationError('PROVIDER_FAILED', 'LYRIA_EMPTY_AUDIO_RESPONSE', true);
      }

      const audioBuffer = Buffer.from(generatedAudio.data, 'base64');
      const audioSeed = `${input.params.projectId}_lyria35_${input.variant}_${Date.now()}`;
      return {
        buffer: audioBuffer,
        mimeType: 'audio/mpeg',
        extension: 'mp3',
        durationSec: modelName === 'lyria-3-clip-preview' ? 30 : Math.min(180, input.durationSec),
        waveform: generateWaveformData(audioSeed, input.variant, 64),
        audioSeed,
        providerJobRef,
        providerInteractionId: interaction.id,
        estimatedCostUsd: modelName === 'lyria-3-clip-preview' ? 0.04 : 0.12,
        hasArtistVocal: !instrumentalOnly,
        isTrueSinging: !instrumentalOnly,
        generationMode: instrumentalOnly ? 'instrumental_preview' : 'melodic_singing',
        canonicalClassification: instrumentalOnly ? 'instrumental_only' : 'true_melodic_singing',
        vocalEffectLabel: 'none',
        lyricsPreservedChars: input.formattedLyrics.trim().length,
        lyricsTruncated: false,
        sungLyricsTranscript: interaction.output_text?.trim() || undefined,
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
