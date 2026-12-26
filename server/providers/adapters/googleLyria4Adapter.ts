import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import { getProviderParameterCapabilities } from '../../services/gulfStyleEngine';
import { getVoiceProfileById } from '../../services/voiceProfileEngine';
import { generateWaveformData } from '../demoAudioSynth';
import {
  AdapterEditInput,
  AdapterEditOutput,
  AdapterGenerationInput,
  AdapterGenerationOutput,
  AudioGenerationError,
  MusicProviderAdapter,
  ProviderCapabilities,
} from './types';

function formatTimestamp(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Official Google Lyria 4 Adapter (`lyria-4`) via @google/genai Interactions API (`v1beta`).
 *
 * Capabilities:
 * - Full-length AI songs (~45s to 5 min) with genuine singing vocals, melody, rhythm, breathing,
 *   structure (Intro/Verse/Chorus/Outro), and arrangement in a single cohesive generation.
 * - Multi-turn editing via `previous_interaction_id`: timestamped section inpainting, outpainting
 *   (prepend/extend up to ~5 min), lyric refinement, instrumental conversion, and single-stem edits.
 * - MP3 (`audio/mpeg`) or opt-in studio WAV (`audio/wav`) output with SynthID watermarking.
 *
 * STRICT PAID-APPROVAL GATE:
 * Will NEVER invoke any live paid Google Lyria 4 request unless BOTH:
 *   1. `GEMINI_API_KEY` is configured with a paid-tier key, AND
 *   2. `LYRIA_4_PAID_ENABLED=true` is explicitly enabled after user approval.
 */
export class GoogleLyria4Adapter implements MusicProviderAdapter {
  readonly id = 'google_lyria_4';
  readonly name = 'Google Lyria 4 (Primary Full Song Generation API)';
  readonly mode = 'real_ai' as const;

  private activeControllers = new Map<string, AbortController>();
  private betaClient: GoogleGenAI | null = null;
  private cachedKey = '';

  isConfigured(): boolean {
    const key = process.env.GEMINI_API_KEY;
    const paidApproved = process.env.LYRIA_4_PAID_ENABLED === 'true';
    return Boolean(key && key.trim().length > 10 && key !== 'MY_GEMINI_API_KEY' && paidApproved);
  }

  private getBetaClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY || '';
    if (!this.betaClient || this.cachedKey !== apiKey) {
      this.cachedKey = apiKey;
      this.betaClient = new GoogleGenAI({
        apiKey,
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
      priorityTier: 'primary',
      isConfigured: this.isConfigured(),
      requiresPaidApproval: true,
      supportsTrueMelodicSinging: true,
      supportsArabicVocals: true,
      supportsCustomArabicLyrics: true,
      supportsGulfDialect: 'prompt_approximated',
      supportsSaudiShayla: 'prompt_approximated',
      supportsTraditionalPercussion: 'prompt_approximated',
      supportsSectionRegeneration: true,
      supportsSongExtension: true,
      supportsStemSeparation: true,
      supportsInstrumentalVersion: true,
      supportsVoiceConsistencyAcrossEdits: true,
      supportedStudios: ['shayla', 'song', 'zaffa'],
      maxPreviewDurationSec: 90,
      maxFullDurationSec: 300,
      outputMimeType: 'audio/wav',
      outputQualityLabel: 'Studio MP3 / Opt-in WAV · Full Song up to 5 min (SynthID)',
      estimatedCostPerPreviewUsd: 0.1,
      estimatedCostPerFullTrackUsd: 0.1,
      estimatedCostPerEditUsd: 0.1,
      commercialLicensingSummaryAr:
        'الاستخدام التجاري مسموح وفق شروط خطة Gemini API / Google Cloud المدفوعة مع علامة SynthID المائية، مع الالتزام بعدم تقليد الفنانين الحقيقيين.',
      commercialLicensingSummaryEn:
        'Commercial use permitted under paid Google Gemini API / Cloud terms with SynthID watermarking; artist impersonation prohibited.',
      officialDocsUrl: 'https://ai.google.dev/gemini-api/docs/music-generation',
      limitationsAr: [
        'يتطلب مفتاح Gemini API مدفوعاً وتفعيل LYRIA_4_PAID_ENABLED=true بموافقة صريحة (~$0.10 لكل طلب أو جولة تعديل).',
        'لا توجد طبقة مجانية لهذا النموذج؛ يجب الحفاظ على بوابة الموافقة مغلقة أثناء التطوير.',
        'اللهجة الخليجية والمقامات ربع التون تُوجّه عبر الوصف والتشكيل والتنقيح متعدد الجولات وتتطلب اختباراً سمعياً عند التفعيل.',
        'لا يقبل إدخال صور (للموسيقى من الصور يُستخدم الاحتياطي Lyria 3.5).',
      ],
      limitationsEn: [
        'Requires a paid Gemini API key & explicit LYRIA_4_PAID_ENABLED=true approval (~$0.10 per generation or edit turn).',
        'No free tier available; strictly gated until explicit billing approval.',
        'Gulf dialect nuances and microtonal Arabic Maqams are prompt-guided and tunable via multi-turn edits.',
        'Does not accept image input (use fallback Lyria 3.5 for image-to-music).',
      ],
      parameterSupport: getProviderParameterCapabilities(this.id),
    };
  }

  /**
   * Builds the full structured Full Song Generation prompt without calling the network.
   * Exposed so automated verification tests can inspect distinct A/B/C musical directions
   * and lyric preservation at $0 cost.
   */
  buildGenerationPrompt(input: AdapterGenerationInput): string {
    const voice = getVoiceProfileById(input.params.vocalProfileId);
    const studioLabel =
      input.studioType === 'zaffa'
        ? 'Luxury Saudi/Gulf Wedding Zaffa (زفة خليجية وسعودية فاخرة)'
        : input.studioType === 'song'
        ? 'Full Arabic / Khaleeji Commercial Song (أغنية عربية وخليجية متكاملة)'
        : 'Authentic Saudi/Gulf Shayla (شيلة سعودية وخليجية أصيلة)';

    const durationTarget = Math.max(45, Math.min(300, Math.round(input.durationSec || 90)));
    const instrumentalOnly = Boolean(input.params.instrumentalOnly);

    const vocalDirective = instrumentalOnly
      ? 'Purely instrumental arrangement with ZERO vocals or singing.'
      : [
          `True melodic singing performance (NOT spoken word, NOT narration, NOT text-to-speech).`,
          `Singer identity & timbre: ${voice.providerVoiceMapping.google_lyria_4?.promptDescriptorEn || voice.providerVoiceMapping.google_lyria_3.promptDescriptorEn}.`,
          `Include natural breathing, Arabic melodic ornamentation (Arab/Melisma), emotional dynamics, and tight rhythm/melody synchronization.`,
          `Sing ONLY these exact Arabic lyrics verbatim without inventing or dropping verses:`,
          input.formattedLyrics,
        ].join('\n');

    return [
      `Production Type: ${studioLabel}${input.subGenre ? ` — Sub-genre: ${input.subGenre}` : ''}.`,
      `Target Duration: approximately ${durationTarget} seconds with a complete professional intro, structured verses/chorus, and resolved outro.`,
      `Concept Variant ${input.variant}: ${input.direction.providerPromptEn}`,
      vocalDirective,
    ].join('\n\n');
  }

  async generateSinglePreview(input: AdapterGenerationInput): Promise<AdapterGenerationOutput> {
    if (!this.isConfigured()) {
      throw new AudioGenerationError(
        'PAID_APPROVAL_REQUIRED',
        'LYRIA_4_PAID_APPROVAL_REQUIRED: محرك الغناء الحقيقي Google Lyria 4 جاهز للربط لكنه مغلق حالياً بانتظار مفتاح Gemini API المدفوع وتفعيل LYRIA_4_PAID_ENABLED=true بموافقتك.',
        false
      );
    }

    if (input.signal?.aborted) {
      throw new AudioGenerationError('GENERATION_CANCELLED', 'تم إلغاء عملية التوليد.', false);
    }

    const providerJobRef = `lyria4_${input.jobId}_${input.variant}_${crypto.randomBytes(3).toString('hex')}`;
    const controller = new AbortController();
    this.activeControllers.set(providerJobRef, controller);
    if (input.signal) {
      input.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    const prompt = this.buildGenerationPrompt(input);
    const wantsWav = input.preferredFormat === 'wav';
    const instrumentalOnly = Boolean(input.params.instrumentalOnly);

    try {
      const client = this.getBetaClient();
      const requestPayload: Record<string, unknown> = {
        model: 'lyria-4',
        input: prompt,
        store: true, // Enables multi-turn section/stem/extension edits via previous_interaction_id
      };
      if (wantsWav) {
        requestPayload.response_format = { type: 'audio', mime_type: 'audio/wav' };
      }

      const interaction = (await (
        client as unknown as {
          interactions: {
            create: (body: Record<string, unknown>) => Promise<{
              id?: string;
              status?: string;
              output_audio?: { data?: string; mime_type?: string };
              output_text?: string;
              steps?: Array<{
                type?: string;
                content?: Array<{ type?: string; data?: string; mime_type?: string }>;
              }>;
            }>;
          };
        }
      ).interactions.create(requestPayload)) as {
        id?: string;
        status?: string;
        output_audio?: { data?: string; mime_type?: string };
        output_text?: string;
        steps?: Array<{
          type?: string;
          content?: Array<{ type?: string; data?: string; mime_type?: string }>;
        }>;
      };

      if (controller.signal.aborted) {
        throw new AudioGenerationError('GENERATION_CANCELLED', 'تم إلغاء التوليد.', false);
      }

      let audioData = interaction.output_audio?.data;
      let rawMimeType = interaction.output_audio?.mime_type;
      if (!audioData && Array.isArray(interaction.steps)) {
        for (const step of interaction.steps) {
          if (step.type === 'model_output' && Array.isArray(step.content)) {
            for (const block of step.content) {
              if (block.type === 'audio' && block.data) {
                audioData = block.data;
                rawMimeType = block.mime_type;
              }
            }
          }
        }
      }

      if (!audioData) {
        throw new AudioGenerationError(
          'PROVIDER_FAILED',
          `لم يُرجع Lyria 4 ملفاً صوتياً صالحاً (الحالة: ${interaction.status || 'unknown'}).`,
          false
        );
      }

      const mimeType: 'audio/mpeg' | 'audio/wav' =
        rawMimeType === 'audio/wav' ? 'audio/wav' : 'audio/mpeg';
      const extension: 'mp3' | 'wav' = mimeType === 'audio/wav' ? 'wav' : 'mp3';
      const audioBuffer = Buffer.from(audioData, 'base64');
      const audioSeed = `${input.params.projectId}_lyria4_${input.variant}_${Date.now()}`;

      return {
        buffer: audioBuffer,
        mimeType,
        extension,
        durationSec: Math.max(45, Math.min(300, Math.round(input.durationSec || 90))),
        waveform: generateWaveformData(audioSeed, input.variant, 64),
        audioSeed,
        providerJobRef,
        providerInteractionId: interaction.id,
        estimatedCostUsd: 0.1,
        hasArtistVocal: !instrumentalOnly,
        isTrueSinging: !instrumentalOnly,
        generationMode: instrumentalOnly ? 'instrumental_preview' : 'melodic_singing',
        canonicalClassification: instrumentalOnly ? 'instrumental_only' : 'true_melodic_singing',
        vocalEffectLabel: 'none',
        lyricsPreservedChars: input.formattedLyrics.trim().length,
        lyricsTruncated: false,
        sungLyricsTranscript: interaction.output_text?.trim() || undefined,
      };
    } catch (err: unknown) {
      if (err instanceof AudioGenerationError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
        throw new AudioGenerationError(
          'QUOTA_EXCEEDED',
          'تم استنفاد حصة Gemini API أو أن المفتاح الحالي على الطبقة المجانية (429 RESOURCE_EXHAUSTED). يتطلب Google Lyria 4 مفتاحاً مرتبطاً بحساب فوترة مدفوع.',
          false
        );
      }
      if (/PROHIBITED_CONTENT|SAFETY|BLOCKED/i.test(msg)) {
        throw new AudioGenerationError(
          'PROVIDER_FAILED',
          `رفض Google Lyria 4 الطلب بسبب سياسة المحتوى (PROHIBITED_CONTENT): ${msg.slice(0, 140)}`,
          false
        );
      }
      throw new AudioGenerationError(
        'PROVIDER_FAILED',
        `تعذر إتمام التوليد عبر Google Lyria 4: ${msg.slice(0, 180)}`,
        false
      );
    } finally {
      this.activeControllers.delete(providerJobRef);
    }
  }

  /**
   * Multi-turn studio editing via Lyria 4 `previous_interaction_id`:
   * - Section regeneration (inpainting M:SS–M:SS)
   * - Song extension (outpainting append/prepend up to ~5 min)
   * - Instrumental version (remove lead vocals while keeping arrangement)
   * - Single-stem isolation or swap
   * - Preserves original vocalist identity across edits automatically!
   */
  async editGeneratedTrack(input: AdapterEditInput): Promise<AdapterEditOutput> {
    if (!this.isConfigured()) {
      throw new AudioGenerationError(
        'PAID_APPROVAL_REQUIRED',
        'LYRIA_4_PAID_APPROVAL_REQUIRED: أدوات التحرير متعدد الجولات (تعديل مقطع / تمديد / فصل المسارات) عبر Google Lyria 4 جاهزة وتنتظر تفعيل المفتاح المدفوع وموافقتك (LYRIA_4_PAID_ENABLED=true).',
        false
      );
    }

    if (!input.previousInteractionId) {
      throw new AudioGenerationError(
        'UNSUPPORTED_OPERATION',
        'يتطلب التحرير متعدد الجولات معرّف جلسة التوليد السابقة (previousInteractionId) من Lyria 4.',
        false
      );
    }

    const providerJobRef = `lyria4_edit_${input.jobId}_${crypto.randomBytes(3).toString('hex')}`;
    const editPrompt = this.buildEditPrompt(input);
    const wantsWav = input.preferredFormat === 'wav';

    const client = this.getBetaClient();
    const requestPayload: Record<string, unknown> = {
      model: 'lyria-4',
      previous_interaction_id: input.previousInteractionId,
      input: editPrompt,
      store: true,
    };
    if (wantsWav) {
      requestPayload.response_format = { type: 'audio', mime_type: 'audio/wav' };
    }

    const edited = (await (
      client as unknown as {
        interactions: {
          create: (body: Record<string, unknown>) => Promise<{
            id?: string;
            status?: string;
            output_audio?: { data?: string; mime_type?: string };
          }>;
        };
      }
    ).interactions.create(requestPayload)) as {
      id?: string;
      status?: string;
      output_audio?: { data?: string; mime_type?: string };
    };

    const generatedAudio = edited.output_audio;
    if (!generatedAudio?.data) {
      throw new AudioGenerationError(
        'PROVIDER_FAILED',
        `فشل تعديل المسار في Lyria 4 (الحالة: ${edited.status || 'unknown'}).`,
        true
      );
    }

    const mimeType: 'audio/mpeg' | 'audio/wav' =
      generatedAudio.mime_type === 'audio/wav' ? 'audio/wav' : 'audio/mpeg';
    const isInstrumental =
      input.operation === 'remove_vocals_instrumental' ||
      (input.operation === 'isolate_stem' && input.targetStem !== 'vocals');

    return {
      buffer: Buffer.from(generatedAudio.data, 'base64'),
      mimeType,
      extension: mimeType === 'audio/wav' ? 'wav' : 'mp3',
      providerInteractionId: edited.id,
      providerJobRef,
      estimatedCostUsd: 0.1,
      isTrueSinging: !isInstrumental,
      generationMode: isInstrumental ? 'instrumental_preview' : 'melodic_singing',
      canonicalClassification: isInstrumental ? 'instrumental_only' : 'true_melodic_singing',
      operation: input.operation,
    };
  }

  buildEditPrompt(input: AdapterEditInput): string {
    const range =
      typeof input.startSec === 'number' && typeof input.endSec === 'number'
        ? `Between ${formatTimestamp(input.startSec)} and ${formatTimestamp(input.endSec)}, `
        : '';

    switch (input.operation) {
      case 'inpaint_section':
        return `${range}regenerate this section while strictly preserving the exact same singer voice identity, tempo, and Maqam mood. ${input.instructionEn}${input.updatedLyrics ? `\nUpdated Arabic lyrics for this section:\n${input.updatedLyrics}` : ''}`;
      case 'extend_song':
        return `${input.extendDirection === 'prepend' ? 'Prepend a professional musical intro before 0:00' : 'Extend the song smoothly after the current ending with a new verse/chorus and natural outro'} while preserving the exact same vocalist timbre and Gulf arrangement. ${input.instructionEn}`;
      case 'remove_vocals_instrumental':
        return `Remove all lead and backing vocals cleanly to produce a studio-grade instrumental/karaoke version keeping the exact percussion, Oud, strings, and bass arrangement. ${input.instructionEn}`;
      case 'isolate_stem':
        return `Isolate ONLY the ${input.targetStem || 'vocals'} stem cleanly for studio mixing and export. ${input.instructionEn}`;
      case 'swap_stem':
        return `${range}replace the ${input.targetStem || 'oud'} stem as requested while keeping the singer vocal performance and rhythm locked. ${input.instructionEn}`;
      case 'edit_lyrics_section':
        return `${range}keep the exact singer voice and melody contour, but sing these updated Arabic lyrics cleanly:\n${input.updatedLyrics || input.instructionEn}`;
      case 'change_performance_emotion':
        return `${range}keep the same singer identity and lyrics, but adjust the vocal emotion and dynamics: ${input.instructionEn}`;
      default:
        return input.instructionEn;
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
