import crypto from 'crypto';
import {
  getOrSynthesizeVocalStem,
  isGeminiConfigured,
  SynthesizedVocalEntry,
  VocalSynthesisError,
} from '../../services/geminiService';
import { getProviderParameterCapabilities } from '../../services/gulfStyleEngine';
import { resolveVoiceProfileStrict } from '../../services/voiceProfileEngine';
import {
  generateWaveformData,
  mapInstrumentsToTrackMix,
  synthesizeShaylaWav,
  SynthOptions,
} from '../demoAudioSynth';
import {
  AdapterGenerationInput,
  AdapterGenerationOutput,
  AudioGenerationError,
  GenerationMode,
  MusicProviderAdapter,
  ProviderCapabilities,
} from './types';

type VocalSynthesizerFn = (input: {
  lyrics: string;
  voiceProfileId?: string;
  dialect?: string;
  mood?: string;
  regionalStyle?: string;
  variant?: 'A' | 'B' | 'C';
}) => Promise<SynthesizedVocalEntry | null>;

type InstrumentalSynthesizerFn = (opts: SynthOptions) => Buffer;

let testVocalSynthesizerOverride: VocalSynthesizerFn | null = null;
let testInstrumentalSynthesizerOverride: InstrumentalSynthesizerFn | null = null;

/**
 * Test-only injection hook strictly gated behind SHEELATI_AUDIO_TEST_MODE=1.
 * Allows Priority 7 tests to verify TTS quota exceeded, missing vocal stem, missing instrumental stem,
 * partial generation failure, and single-preview retry deterministically without burning paid/live API quota.
 */
export function __configureHybridAudioTestHooks(hooks: {
  vocalSynthesizer?: VocalSynthesizerFn | null;
  instrumentalSynthesizer?: InstrumentalSynthesizerFn | null;
}): void {
  if (process.env.SHEELATI_AUDIO_TEST_MODE !== '1') {
    throw new Error('__configureHybridAudioTestHooks is disabled outside SHEELATI_AUDIO_TEST_MODE=1');
  }
  if (hooks.vocalSynthesizer !== undefined) {
    testVocalSynthesizerOverride = hooks.vocalSynthesizer;
  }
  if (hooks.instrumentalSynthesizer !== undefined) {
    testInstrumentalSynthesizerOverride = hooks.instrumentalSynthesizer;
  }
}

function isValidWavBuffer(buf: Buffer | undefined | null): buf is Buffer {
  if (!buf || !Buffer.isBuffer(buf) || buf.length <= 44) return false;
  return (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  );
}

/**
 * Sheelati Hybrid Vocal + Gulf Maqam DSP Engine (Phase 2.8 Hardened).
 *
 * Strict Reliability & Honesty Rules:
 * 1. NEVER marks a preview ready if a required vocal stem is missing or failed (no silent instrumental fallback!).
 * 2. Strictly validates voice profiles — rejects disabled group/chorus profiles instead of silently swapping to solo voices.
 * 3. Preserves complete user lyrics (zero 380-char truncation) and strips all structural labels.
 * 4. Directly wires user instrument sliders (params.instruments) and exact BPM into DSP synthesis.
 * 5. Honestly labels output generationMode (spoken_poetry_with_music / rhythmic_spoken_poetry / instrumental_preview)
 *    and stereo doubling (double_tracking / stereo_doubling) — never claims true melodic singing or real group choir.
 */
export class SheelatiHybridAdapter implements MusicProviderAdapter {
  readonly id = 'sheelati_hybrid_vocal_dsp';
  readonly name = 'Sheelati Hybrid Arabic Vocal + Gulf Maqam DSP';
  readonly mode = 'hybrid_demo' as const;

  isConfigured(): boolean {
    return true;
  }

  getCapabilities(): ProviderCapabilities {
    return {
      providerId: this.id,
      name: this.name,
      mode: this.mode,
      priorityTier: 'isolated_preview',
      isConfigured: true,
      requiresPaidApproval: false,
      supportsTrueMelodicSinging: false,
      supportsArabicVocals: isGeminiConfigured(),
      supportsCustomArabicLyrics: isGeminiConfigured(),
      supportsGulfDialect: 'prompt_approximated',
      supportsSaudiShayla: 'direct',
      supportsTraditionalPercussion: 'direct',
      supportsSectionRegeneration: false,
      supportsSongExtension: false,
      supportsStemSeparation: false,
      supportsInstrumentalVersion: true,
      supportsVoiceConsistencyAcrossEdits: false,
      supportedStudios: ['shayla', 'song', 'zaffa'],
      maxPreviewDurationSec: 45,
      maxFullDurationSec: 60,
      outputMimeType: 'audio/wav',
      outputQualityLabel: '44.1 kHz 16-bit Stereo WAV (Poetic TTS + Gulf Maqam DSP)',
      estimatedCostPerPreviewUsd: 0.002,
      estimatedCostPerFullTrackUsd: 0.005,
      commercialLicensingSummaryAr:
        'محرك معاينة هجين (إلقاء شعري عربي بـ Gemini TTS + توزيع مقامات وإيقاعات خليجية DSP) — لا ينتج غناءً لحنياً كاملاً، ويرفض تلقائياً المعاينات التي يفشل فيها توليد الصوت.',
      commercialLicensingSummaryEn:
        'Hybrid preview engine (Gemini Arabic TTS poetic recitation + Gulf Maqam DSP) — honestly disclosed as non-melodic speech recitation over Gulf backing, with strict vocal-stem failure reporting.',
      officialDocsUrl: 'https://ai.google.dev/gemini-api/docs/speech-generation',
      limitationsAr: [
        'ينتج إلقاءً شعرياً عربياً (Spoken Poetry) مدمجاً مع توزيع خليجي DSP — وليس غناءً لحنياً كاملاً بالذكاء الاصطناعي.',
        'المقام العربي ربع التون يُطبّق على الآلات الخلفية (العود والوتريات والبيس) فقط؛ صوت Gemini TTS لا يلتزم بالمقام اللحني.',
        'الأصوات الجماعية (كورال حقيقي) معطّلة في هذا الوضع؛ يتوفر فقط مؤثر التضعيف الستيريو (Double Tracking).',
      ],
      limitationsEn: [
        'Produces spoken Arabic poetry via Gemini TTS over Gulf Maqam DSP — NOT melodic AI singing.',
        'Quarter-tone Arabic Maqam applies strictly to backing instruments; TTS voice does not follow musical pitch.',
        'True group choir profiles are disabled in TTS mode; only Stereo Doubling DSP is available.',
      ],
      parameterSupport: getProviderParameterCapabilities(this.id),
    };
  }

  async generateSinglePreview(input: AdapterGenerationInput): Promise<AdapterGenerationOutput> {
    if (input.signal?.aborted) {
      throw new AudioGenerationError('GENERATION_CANCELLED', 'تم إلغاء عملية التوليد بناءً على طلبك.', false);
    }

    const providerJobRef = `hybrid_${input.jobId}_${input.variant}_${crypto.randomBytes(3).toString('hex')}`;
    const audioSeed = `${input.params.projectId}_${input.direction.targetMaqam}_${input.direction.targetRegionalStyle}_${input.variant}_${Date.now()}`;
    const noMusic = input.params.category === 'no_music';
    const instrumentalOnly = Boolean(input.params.instrumentalOnly);

    let vocalWavBuffer: Buffer | undefined;
    let vocalId: string | undefined;
    let lyricsPreservedChars = input.formattedLyrics.trim().length;
    let adaptedDurationSec = Math.max(18, Math.min(45, input.durationSec || 24));
    let generationMode: GenerationMode = 'instrumental_preview';

    if (!instrumentalOnly) {
      // 1. Strict voice profile validation (NEVER silently substitutes disabled group/chorus profiles!)
      const voiceResolution = resolveVoiceProfileStrict(
        input.params.vocalProfileId || 'male_deep_powerful',
        this.id
      );
      if (!voiceResolution.ok) {
        throw new AudioGenerationError(
          voiceResolution.code,
          voiceResolution.error,
          false
        );
      }

      if (!input.formattedLyrics.trim()) {
        throw new AudioGenerationError(
          'VOCAL_STEM_MISSING',
          'لا توجد كلمات عربية صالحة لتوليد الأداء الصوتي.',
          false
        );
      }

      const useTestVocal =
        process.env.SHEELATI_AUDIO_TEST_MODE === '1' && testVocalSynthesizerOverride;

      if (!useTestVocal && !isGeminiConfigured()) {
        throw new AudioGenerationError(
          'VOCAL_STEM_MISSING',
          'خدمة توليد الصوت العربي (Gemini TTS) غير مهيأة بمفتاح API صالح. لن يتم إصدار معاينة آلية بديلة دون موافقتك.',
          false
        );
      }

      let vocalEntry: SynthesizedVocalEntry | null = null;
      try {
        vocalEntry = useTestVocal
          ? await testVocalSynthesizerOverride!({
              lyrics: input.formattedLyrics,
              voiceProfileId: voiceResolution.profile.voiceId,
              dialect: input.params.dialect,
              mood: input.params.mood,
              regionalStyle: input.direction.targetRegionalStyle,
              variant: input.variant,
            })
          : await getOrSynthesizeVocalStem({
              lyrics: input.formattedLyrics,
              voiceProfileId: voiceResolution.profile.voiceId,
              dialect: input.params.dialect,
              mood: input.params.mood,
              regionalStyle: input.direction.targetRegionalStyle,
            });
      } catch (err: unknown) {
        if (err instanceof AudioGenerationError) throw err;
        if (err instanceof VocalSynthesisError) {
          if (err.code === 'QUOTA_EXCEEDED') {
            throw new AudioGenerationError('QUOTA_EXCEEDED', err.message, true);
          }
          if (
            err.code === 'VOICE_PROFILE_UNSUPPORTED' ||
            err.code === 'VOICE_PROFILE_NOT_FOUND'
          ) {
            throw new AudioGenerationError(err.code, err.message, false);
          }
          throw new AudioGenerationError('VOCAL_STEM_MISSING', err.message, true);
        }
        const msg = err instanceof Error ? err.message : String(err);
        if (/429|RESOURCE_EXHAUSTED|QUOTA/i.test(msg)) {
          throw new AudioGenerationError(
            'QUOTA_EXCEEDED',
            'تم استنفاد حصة توليد الصوت (Gemini TTS 429 / Quota Exceeded). لم يتم توليد معاينة صامتة أو موسيقية بديلة.',
            true
          );
        }
        throw new AudioGenerationError(
          'VOCAL_STEM_MISSING',
          `فشل توليد المسار الصوتي العربي للمعاينة: ${msg.slice(0, 180)}`,
          true
        );
      }

      // CRITICAL PRIORITY 3 CHECK: Never mark preview ready when required vocal stem is missing/empty!
      if (!vocalEntry || !isValidWavBuffer(vocalEntry.buffer)) {
        throw new AudioGenerationError(
          'VOCAL_STEM_MISSING',
          'لم يُنتَج مسار صوتي عربي صالح (Vocal Stem Missing). تم إيقاف تجهيز المعاينة بدلاً من تقديم موسيقى صامتة.',
          true
        );
      }

      vocalWavBuffer = vocalEntry.buffer;
      vocalId = vocalEntry.vocalId;
      lyricsPreservedChars = vocalEntry.lyricsPreservedChars || input.formattedLyrics.trim().length;
      adaptedDurationSec = Math.max(18, Math.min(60, Math.ceil(vocalEntry.durationSec + 2.8)));
      generationMode =
        voiceResolution.profile.voiceCategory === 'rhythmic_spoken_poetry'
          ? 'rhythmic_spoken_poetry'
          : 'spoken_poetry_with_music';
    }

    if (input.signal?.aborted) {
      throw new AudioGenerationError('GENERATION_CANCELLED', 'تم إلغاء عملية التوليد بناءً على طلبك.', false);
    }

    // Honest vocal doubling label (never claims real group choir)
    const rawPerf = input.params.performanceType || 'solo';
    const useStereoDoubling =
      rawPerf === 'double_tracking' ||
      rawPerf === 'stereo_doubling' ||
      rawPerf === 'group' ||
      rawPerf === 'chorus_response' ||
      input.variant === 'C';
    const effectivePerf = useStereoDoubling ? 'stereo_doubling' : 'solo';

    // Priority 6: Directly wire user's instrument sliders & exact single-computed BPM into DSP
    const mixOverride = mapInstrumentsToTrackMix(
      input.params.instruments,
      input.variant,
      noMusic
    );

    const synthOpts: SynthOptions = {
      audioSeed,
      variant: input.variant,
      maqam: input.direction.targetMaqam,
      bpm: input.direction.targetBpm,
      exactBpm: true, // Prevents double BPM offset!
      regionalStyle: input.direction.targetRegionalStyle,
      isMaster: false,
      bitDepth: 16,
      durationSec: adaptedDurationSec,
      reverb: input.params.production?.reverb ?? 44,
      echo: input.params.production?.echo ?? 26,
      stereoWidth: input.params.production?.stereoWidth ?? 78,
      noMusic,
      mix: mixOverride,
      vocalWavBuffer,
      performanceType: effectivePerf,
      vocalBalance: input.params.production?.vocalBalance ?? 80,
    };

    const synthFn =
      process.env.SHEELATI_AUDIO_TEST_MODE === '1' && testInstrumentalSynthesizerOverride
        ? testInstrumentalSynthesizerOverride
        : synthesizeShaylaWav;

    let wavBuffer: Buffer;
    try {
      wavBuffer = synthFn(synthOpts);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new AudioGenerationError(
        'INSTRUMENTAL_STEM_MISSING',
        `فشل توليد التوزيع الموسيقي الخلفي (Instrumental Stem Failed): ${msg.slice(0, 180)}`,
        true
      );
    }

    if (!isValidWavBuffer(wavBuffer)) {
      throw new AudioGenerationError(
        'INSTRUMENTAL_STEM_MISSING',
        'فشل إنتاج ملف التوزيع الصوتي (ملف WAV غير صالح أو فارغ).',
        true
      );
    }

    return {
      buffer: wavBuffer,
      mimeType: 'audio/wav',
      extension: 'wav',
      durationSec: adaptedDurationSec,
      waveform: generateWaveformData(audioSeed, input.variant, 64),
      audioSeed,
      providerJobRef,
      estimatedCostUsd: vocalId ? 0.002 : 0.0002,
      vocalId,
      hasArtistVocal: Boolean(vocalId),
      isTrueSinging: false,
      generationMode,
      canonicalClassification: instrumentalOnly || !vocalId ? 'instrumental_only' : 'spoken_poetry_tts',
      vocalEffectLabel: useStereoDoubling && Boolean(vocalId) ? 'stereo_doubling' : 'none',
      lyricsPreservedChars,
      lyricsTruncated: false,
    };
  }

  async cancelRequest(_providerJobRef: string): Promise<boolean> {
    return true;
  }
}
