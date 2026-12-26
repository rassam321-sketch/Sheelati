import { GoogleGenAI } from '@google/genai';
import { createPersistentMapStore } from '../persistentStore';
import {
  LyriaModelCapability,
  LyriaModelId,
  LyriaPreflightReport,
  LyriaProviderCapabilitiesSnapshot,
  LyriaRetryPolicy,
  OneTimeTestGuardState,
  ProducerEngineSettings,
} from './types';

export type Lyria4StudioEditOperation =
  | 'inpaint_section'
  | 'extend_song'
  | 'stem_edit'
  | 'edit_lyrics_section';

export type Lyria4StemTarget = 'vocals' | 'drums' | 'oud' | 'strings' | 'bass' | 'chorus';
export type Lyria4StemAction = 'isolate' | 'remove' | 'add' | 'swap';

export interface InstrumentalReferenceAudioInput {
  base64: string;
  mimeType: 'audio/mpeg' | 'audio/wav';
  fileName?: string;
  referenceMode?: 'style_reference' | 'timeline_locked';
  confirmedInstrumentalOnly: boolean;
}

export interface LyriaExecutionRequest {
  jobId?: string;
  requestId?: string;
  modelId: LyriaModelId;
  promptEn: string;
  preferredFormat: 'mp3' | 'wav';
  previousInteractionId?: string;
  /** Strictly ignored in paid execution: automatic fallback to another paid model is forbidden. */
  allowFallbackToLyria35?: boolean;
  instrumentalReferenceAudio?: InstrumentalReferenceAudioInput;
}

export function normalizeInstrumentalAudioMime(
  rawMime?: string,
  fileName?: string
): 'audio/mpeg' | 'audio/wav' | null {
  const m = String(rawMime || '').trim().toLowerCase();
  const ext = String(fileName || '').trim().toLowerCase();
  if (m === 'audio/mpeg' || m === 'audio/mp3' || (!m && ext.endsWith('.mp3'))) {
    return 'audio/mpeg';
  }
  if (
    m === 'audio/wav' ||
    m === 'audio/x-wav' ||
    m === 'audio/wave' ||
    (!m && ext.endsWith('.wav'))
  ) {
    return 'audio/wav';
  }
  return null;
}

function formatLyriaTimestamp(sec: number): string {
  const safe = Math.max(0, Math.min(300, Math.round(sec)));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function buildLyria4StudioEditPrompt(input: {
  operation: Lyria4StudioEditOperation;
  startSec?: number;
  endSec?: number;
  extendDirection?: 'append' | 'prepend';
  stemAction?: Lyria4StemAction;
  targetStem?: Lyria4StemTarget;
  instructionAr?: string;
  updatedLyrics?: string;
}): { editInstructionEn: string; labelAr: string } {
  const note = (input.instructionAr || '').trim();
  const lyrics = (input.updatedLyrics || '').trim();
  const hasRange =
    typeof input.startSec === 'number' &&
    typeof input.endSec === 'number' &&
    input.endSec > input.startSec;
  const rangePrefix = hasRange
    ? `Between ${formatLyriaTimestamp(input.startSec!)} and ${formatLyriaTimestamp(input.endSec!)}, `
    : '';

  switch (input.operation) {
    case 'inpaint_section': {
      const timeLabel = hasRange
        ? `${formatLyriaTimestamp(input.startSec!)}–${formatLyriaTimestamp(input.endSec!)}`
        : 'المقطع المحدد';
      return {
        labelAr: `تعديل مقطع زمني (${timeLabel})`,
        editInstructionEn:
          `${rangePrefix}regenerate and refine this musical section while strictly preserving the exact same Arabic vocalist timbre, Gulf regional identity, tempo, and overall mix cohesion.` +
          (note ? ` Creative direction: ${note}.` : '') +
          (lyrics ? `\nSing these EXACT Arabic lyrics cleanly in this section:\n${lyrics}` : ''),
      };
    }
    case 'extend_song': {
      const isPrepend = input.extendDirection === 'prepend';
      return {
        labelAr: isPrepend ? 'إضافة مقدمة موسيقية (Outpaint Prepend)' : 'تمديد نهاية العمل (Outpaint Extend)',
        editInstructionEn: isPrepend
          ? `Prepend a grand, authentic Saudi/Gulf musical intro before 0:00 that builds organically into the existing opening while keeping the exact same instrumentation, key, and tempo.${
              note ? ` Additional direction: ${note}.` : ''
            }`
          : `Extend the song seamlessly after the current ending (staying within the 5-minute maximum) with a cohesive new climax chorus and resolved ceremonial outro preserving the exact same vocalist identity and Gulf arrangement.${
              note ? ` Additional direction: ${note}.` : ''
            }${lyrics ? `\nSing these EXACT Arabic lyrics in the extended section:\n${lyrics}` : ''}`,
      };
    }
    case 'stem_edit': {
      const stem = input.targetStem || 'drums';
      const action = input.stemAction || 'swap';
      const stemLabels: Record<Lyria4StemTarget, string> = {
        vocals: 'lead Arabic vocals',
        drums: 'traditional Gulf drums and percussion (Al-Zeer/Daf)',
        oud: 'Arabic Oud',
        strings: 'Arabic orchestral strings',
        bass: 'low-end bass',
        chorus: 'male group chorus / Raddat responses',
      };
      const stemLabelsAr: Record<Lyria4StemTarget, string> = {
        vocals: 'الغناء الرئيسي',
        drums: 'الطبول والإيقاع',
        oud: 'العود',
        strings: 'الوتريات',
        bass: 'الباص',
        chorus: 'الكورال والردّات',
      };
      const actionLabelsAr: Record<Lyria4StemAction, string> = {
        isolate: 'عزل مسار',
        remove: 'إزالة مسار',
        add: 'إضافة مسار',
        swap: 'تبديل/تحسين مسار',
      };
      const targetDesc = stemLabels[stem];
      let verbInstruction = '';
      if (action === 'isolate') {
        verbInstruction = `${rangePrefix}isolate ONLY the ${targetDesc} stem cleanly while muting all other layers for studio mixing.`;
      } else if (action === 'remove') {
        verbInstruction =
          stem === 'vocals'
            ? `${rangePrefix}remove all lead and backing vocals cleanly to create a pure studio instrumental/karaoke version while keeping the exact percussion and arrangement intact.`
            : `${rangePrefix}remove the ${targetDesc} cleanly while preserving the lead Arabic vocals and all remaining instruments.`;
      } else if (action === 'add') {
        verbInstruction = `${rangePrefix}add rich, authentic ${targetDesc} blended naturally with the existing Arabic vocals and Gulf groove.`;
      } else {
        verbInstruction = `${rangePrefix}replace and upgrade the ${targetDesc} while locking strictly to the existing Arabic vocal performance and tempo.`;
      }
      return {
        labelAr: `${actionLabelsAr[action]} (${stemLabelsAr[stem]})`,
        editInstructionEn: `${verbInstruction}${note ? ` Specific instruction: ${note}.` : ''}`,
      };
    }
    case 'edit_lyrics_section': {
      const timeLabel = hasRange
        ? ` (${formatLyriaTimestamp(input.startSec!)}–${formatLyriaTimestamp(input.endSec!)})`
        : '';
      return {
        labelAr: `تعديل كلمات الغناء مع حفظ الصوت${timeLabel}`,
        editInstructionEn:
          `${rangePrefix}keep the exact same singer voice, melody contour, rhythm, and Gulf instrumentation, but sing these updated Arabic lyrics verbatim with crystal-clear pronunciation:\n${
            lyrics || note
          }` + (note && lyrics ? `\nPerformance note: ${note}.` : ''),
      };
    }
  }
}

export interface LyriaExecutionResponse {
  ok: true;
  modelId: LyriaModelId;
  providerInteractionId?: string;
  audioBuffer?: Buffer;
  mimeType?: 'audio/mpeg' | 'audio/wav';
  extension?: 'mp3' | 'wav';
  mockTestFileName?: string;
  sungLyricsTranscript?: string;
  estimatedCostUsd: number;
  isTrueLyriaAudio: boolean;
  isMockTest: boolean;
  providerFallbackUsed: boolean;
  durationSecHint?: number;
}

export interface IMusicGenerationProviderAdapter {
  readonly providerName: string;
  execute(req: LyriaExecutionRequest): Promise<LyriaExecutionResponse>;
}

const engineSettingsStore = createPersistentMapStore<{
  mockModeEnabled: boolean;
  updatedAt: string;
  updatedBy: string;
}>('producer_engine_settings');

interface PersistedOneTimeTestRecord {
  status: 'locked' | 'armed' | 'consumed';
  armed: boolean;
  authorizedForSingleOperation?: boolean;
  maxCalls: number;
  callsUsed: number;
  totalPaidCallsAllTime: number;
  targetModel: LyriaModelId;
  armedBy?: string;
  armedAt?: string;
  lastConsumedJobId?: string;
  lastConsumedAt?: string;
  lastConsumedModel?: LyriaModelId;
  reasonAr?: string;
}

const oneTimeTestStore = createPersistentMapStore<PersistedOneTimeTestRecord>(
  'producer_one_time_test_guard'
);

export const LYRIA_RETRY_POLICY: LyriaRetryPolicy = {
  autoRetryPaidCalls: false,
  autoFallbackPaidModel: false,
  maxUpstreamAttemptsPerRequest: 1,
  idempotencyProtectionEnabled: true,
  policySummaryAr:
    'ممنوع إعادة المحاولة التلقائية أو التبديل التلقائي لنموذج مدفوع آخر: كل طلب مدفوع يُرسل مرة واحدة فقط (maxAttempts = 1) مع حجز ذرّي قبل الإرسال.',
};

export type LyriaGateErrorCode =
  | 'LYRIA_PAID_ACTIVATION_REQUIRED'
  | 'LYRIA_ONE_TIME_TEST_REQUIRED'
  | 'LYRIA_ONE_TIME_TEST_EXHAUSTED'
  | 'VOCAL_REFERENCE_PROHIBITED'
  | 'UNSUPPORTED_MULTI_TURN_MODEL'
  | 'LYRIA_MODEL_UNAVAILABLE'
  | 'LYRIA_UPSTREAM_TRANSIENT'
  | 'LYRIA_UPSTREAM_FAILED'
  | 'LYRIA_INVALID_AUDIO_OUTPUT'
  | 'LYRIA_MISSING_REAL_AUDIO'
  | 'LYRIA_CONTENT_REJECTED'
  | 'LYRIA_QUOTA_EXHAUSTED'
  | 'LYRIA_AUTH_FAILED'
  | 'MOCK_SIMULATED_FAILURE';

export class LyriaGateError extends Error {
  readonly code: LyriaGateErrorCode;
  readonly retryable: boolean;
  readonly mayHaveExecutedUpstream: boolean;

  constructor(
    code: LyriaGateErrorCode,
    message: string,
    retryable = false,
    mayHaveExecutedUpstream = false
  ) {
    super(message);
    this.name = 'LyriaGateError';
    this.code = code;
    this.retryable = retryable;
    this.mayHaveExecutedUpstream = mayHaveExecutedUpstream;
  }
}

export const VERIFIED_LYRIA_MODELS: LyriaModelCapability[] = [
  {
    modelId: 'lyria-4',
    displayName: 'Google Lyria 4 (Primary Full-Song Singing Engine)',
    priority: 'primary',
    minDurationSec: 45,
    maxDurationSec: 300,
    supportsArabicVocals: true,
    supportsCustomLyrics: true,
    supportsMultiTurnEditing: true,
    supportsPartialSectionInpaint: true,
    supportsOutpaintingExtend: true,
    supportsSingleStemEdit: true,
    supportsInstrumentalReferenceAudio: true,
    supportsVocalReferenceAudio: false,
    supportsImageInput: false,
    outputFormats: ['audio/mpeg', 'audio/wav'],
    estimatedCostPerCallUsd: 0.1,
    notesAr: [
      'يدعم توليد أغانٍ وشيلات وزفات كاملة بغناء حقيقي (من ٤٥ ثانية حتى ٥ دقائق) بصيغة MP3 أو WAV مع علامة SynthID.',
      'يدعم التعديل متعدد الجولات عبر previous_interaction_id (تعديل مقطع زمني، تمديد العمل، عزل/تبديل مسار آلي، تحسين الغناء).',
      'يقبل مرجعاً صوتياً آلياً فقط (بدون غناء؛ رفع أي مقطع يحتوي على غناء يُرفض رسمياً بـ PROHIBITED_CONTENT).',
      'يتطلب تفعيل الفوترة ومفتاح Gemini API مدفوع وموافقة صريحة عبر LYRIA_4_PAID_ENABLED=true.',
    ],
  },
  {
    modelId: 'lyria-3.5',
    displayName: 'Google Lyria 3.5 (Documented Fallback Full-Song Engine)',
    priority: 'fallback',
    minDurationSec: 30,
    maxDurationSec: 180,
    supportsArabicVocals: true,
    supportsCustomLyrics: true,
    supportsMultiTurnEditing: false,
    supportsPartialSectionInpaint: false,
    supportsOutpaintingExtend: false,
    supportsSingleStemEdit: false,
    supportsInstrumentalReferenceAudio: false,
    supportsVocalReferenceAudio: false,
    supportsImageInput: true,
    outputFormats: ['audio/mpeg'],
    estimatedCostPerCallUsd: 0.08,
    notesAr: [
      'النموذج الاحتياطي الرسمي الموثّق في واجهة Gemini Interactions API (بديلاً عن مسمى Lyria 3 Pro غير الموجود رسمياً).',
      'يدعم توليد أغانٍ كاملة حتى ٣ دقائق بصيغة MP3 فقط وهو أحادي الجولة.',
    ],
  },
  {
    modelId: 'lyria-3-clip-preview',
    displayName: 'Google Lyria 3 Clip Preview (30s Musical Clips)',
    priority: 'clip',
    minDurationSec: 15,
    maxDurationSec: 30,
    supportsArabicVocals: true,
    supportsCustomLyrics: true,
    supportsMultiTurnEditing: false,
    supportsPartialSectionInpaint: false,
    supportsOutpaintingExtend: false,
    supportsSingleStemEdit: false,
    supportsInstrumentalReferenceAudio: false,
    supportsVocalReferenceAudio: false,
    supportsImageInput: true,
    outputFormats: ['audio/mpeg'],
    estimatedCostPerCallUsd: 0.04,
    notesAr: [
      'مخصص للمقاطع القصيرة (٣٠ ثانية) بصيغة MP3 فقط.',
      'لا يدعم التعديل متعدد الجولات.',
    ],
  },
];

/**
 * Validates that an audio binary returned by Google Lyria is genuine, non-empty,
 * has a valid WAV/MP3 container signature, and (for PCM WAV) is not a silent file.
 */
function validateGenuineLyriaAudioBuffer(
  buffer: Buffer,
  mimeType: 'audio/mpeg' | 'audio/wav'
): { valid: true } | { valid: false; reasonAr: string } {
  if (!buffer || buffer.length < 4096) {
    return {
      valid: false,
      reasonAr: 'الملف الصوتي المستلم من Google Lyria فارغ أو أصغر من الحد الأدنى الصالح للتشغيل.',
    };
  }

  if (mimeType === 'audio/wav') {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const wave = buffer.subarray(8, 12).toString('ascii');
    if (riff !== 'RIFF' || wave !== 'WAVE') {
      return {
        valid: false,
        reasonAr: 'ترويسة ملف WAV المستلم من Google Lyria غير صالحة.',
      };
    }
    let peak = 0;
    const sampleEnd = Math.min(buffer.length - 2, 44 + 48000);
    for (let i = 44; i < sampleEnd; i += 2) {
      const v = Math.abs(buffer.readInt16LE(i));
      if (v > peak) peak = v;
    }
    if (peak < 16) {
      return {
        valid: false,
        reasonAr: 'الملف الصوتي المستلم من Google Lyria صامت ولا يحتوي على إشارة صوتية صالحة.',
      };
    }
    return { valid: true };
  }

  const hasId3 = buffer.subarray(0, 3).toString('ascii') === 'ID3';
  let hasFrameSync = false;
  const scanLimit = Math.min(buffer.length - 2, 4096);
  for (let i = 0; i < scanLimit; i++) {
    if (buffer[i] === 0xff && (buffer[i + 1] & 0xe0) === 0xe0) {
      hasFrameSync = true;
      break;
    }
  }
  if (!hasId3 && !hasFrameSync) {
    return {
      valid: false,
      reasonAr: 'تنسيق ملف MP3 المستلم من Google Lyria غير صالح للتشغيل.',
    };
  }

  return { valid: true };
}

/**
 * Estimates real audio duration in seconds directly from WAV RIFF headers or MPEG Layer III frames.
 */
function estimateRealAudioDurationSec(
  buffer: Buffer,
  mimeType: 'audio/mpeg' | 'audio/wav'
): number | undefined {
  try {
    if (mimeType === 'audio/wav' && buffer.length >= 44) {
      const byteRate = buffer.readUInt32LE(28);
      if (byteRate > 0) {
        // Locate 'data' chunk accurately
        let offset = 12;
        while (offset + 8 <= buffer.length) {
          const chunkId = buffer.subarray(offset, offset + 4).toString('ascii');
          const chunkSize = buffer.readUInt32LE(offset + 4);
          if (chunkId === 'data') {
            return Math.max(1, Math.round(chunkSize / byteRate));
          }
          offset += 8 + chunkSize + (chunkSize % 2);
        }
        return Math.max(1, Math.round((buffer.length - 44) / byteRate));
      }
      return undefined;
    }

    // MP3 frame header duration parser (MPEG-1/2/2.5 Layer III)
    let pos = 0;
    if (buffer.length > 10 && buffer.subarray(0, 3).toString('ascii') === 'ID3') {
      const tagSize =
        ((buffer[6] & 0x7f) << 21) |
        ((buffer[7] & 0x7f) << 14) |
        ((buffer[8] & 0x7f) << 7) |
        (buffer[9] & 0x7f);
      pos = 10 + tagSize;
    }

    const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
    const BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
    const SAMPLE_RATES: Record<number, number[]> = {
      3: [44100, 48000, 32000], // MPEG-1
      2: [22050, 24000, 16000], // MPEG-2
      0: [11025, 12000, 8000], // MPEG-2.5
    };

    let totalSec = 0;
    let frames = 0;
    while (pos + 4 < buffer.length) {
      if (buffer[pos] !== 0xff || (buffer[pos + 1] & 0xe0) !== 0xe0) {
        pos += 1;
        continue;
      }
      const versionBits = (buffer[pos + 1] >> 3) & 0x03;
      const layerBits = (buffer[pos + 1] >> 1) & 0x03;
      const bitrateIdx = (buffer[pos + 2] >> 4) & 0x0f;
      const srIdx = (buffer[pos + 2] >> 2) & 0x03;
      const padding = (buffer[pos + 2] >> 1) & 0x01;

      if (versionBits === 1 || layerBits !== 1 || bitrateIdx === 0 || bitrateIdx === 15 || srIdx === 3) {
        pos += 1;
        continue;
      }
      const srList = SAMPLE_RATES[versionBits];
      const sampleRate = srList ? srList[srIdx] : 0;
      const bitrateKbps = versionBits === 3 ? BITRATES_V1_L3[bitrateIdx] : BITRATES_V2_L3[bitrateIdx];
      if (!sampleRate || !bitrateKbps) {
        pos += 1;
        continue;
      }

      const samplesPerFrame = versionBits === 3 ? 1152 : 576;
      const frameLen = Math.floor(((samplesPerFrame / 8) * bitrateKbps * 1000) / sampleRate) + padding;
      if (frameLen < 4 || pos + frameLen > buffer.length) break;

      totalSec += samplesPerFrame / sampleRate;
      frames += 1;
      pos += frameLen;
    }

    if (frames > 10 && totalSec > 1) {
      return Math.round(totalSec);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Strictly UI & state-machine QA Mock Adapter (zero cost, zero external calls, ZERO synthetic audio).
 * NEVER generates oscillator/sine tones or placeholder WAV files and NEVER marks unproduced audio as completed.
 */
export class MockLyriaTestAdapter implements IMusicGenerationProviderAdapter {
  readonly providerName = 'mock_lyria_qa_harness';

  async execute(
    req: LyriaExecutionRequest & { slotNumber?: number; simulateFailure?: boolean }
  ): Promise<LyriaExecutionResponse> {
    const slot = Math.max(1, Math.min(3, req.slotNumber || 1));

    if (req.simulateFailure) {
      throw new LyriaGateError(
        'MOCK_SIMULATED_FAILURE',
        `محاكاة فشل متعمّدة لخانة الاختبار رقم ${slot} للتحقق من انتقال الحالة (Pending → Processing → Failed) دون أي استدعاء مدفوع ($0).`,
        true,
        false
      );
    }

    return {
      ok: true,
      modelId: req.modelId,
      providerInteractionId: undefined,
      audioBuffer: undefined,
      mimeType: undefined,
      extension: undefined,
      mockTestFileName: undefined,
      sungLyricsTranscript: undefined,
      estimatedCostUsd: 0,
      isTrueLyriaAudio: false,
      isMockTest: true,
      providerFallbackUsed: false,
      durationSecHint: undefined,
    };
  }
}

/**
 * LyriaProviderAdapter:
 * Single authoritative integration boundary for Google Lyria (`lyria-4`, `lyria-3.5`, `lyria-3-clip-preview`)
 * via the official `@google/genai` `v1beta` Interactions API.
 *
 * ZERO SIMULATION GUARANTEE:
 * Live mode never substitutes TTS, voiceover, or instrumental DSP audio for Google Lyria.
 * Strictly blocks all paid calls until LYRIA_4_PAID_ENABLED === 'true'.
 */
export class LyriaProviderAdapter implements IMusicGenerationProviderAdapter {
  readonly providerName = 'google_lyria';
  private betaClient: GoogleGenAI | null = null;
  private cachedKey = '';

  private hasArmedSingleOperationAuthorization(): boolean {
    const stored = oneTimeTestStore.get('default');
    return Boolean(
      stored &&
        stored.status === 'armed' &&
        stored.armed === true &&
        stored.authorizedForSingleOperation === true &&
        stored.maxCalls === 1 &&
        Math.max(0, Number(stored.callsUsed || 0)) === 0
    );
  }

  isPaidGateEnabled(): boolean {
    return process.env.LYRIA_4_PAID_ENABLED === 'true' || this.hasArmedSingleOperationAuthorization();
  }

  isGeminiKeyConfigured(): boolean {
    const key = process.env.GEMINI_API_KEY;
    return Boolean(key && key.trim().length > 10 && key !== 'MY_GEMINI_API_KEY');
  }

  isLiveReady(): boolean {
    return this.isPaidGateEnabled() && this.isGeminiKeyConfigured();
  }

  isMockTestModeAllowed(): boolean {
    return process.env.NODE_ENV !== 'production' && !this.isPaidGateEnabled();
  }

  getEngineSettings(): ProducerEngineSettings {
    const paidLyria4Enabled = this.isPaidGateEnabled();
    const mockAllowed = this.isMockTestModeAllowed();
    const stored = engineSettingsStore.get('default');
    // Default Mock Mode to FALSE so normal users never hit synthetic/mock flows
    const mockModeEnabled = mockAllowed ? Boolean(stored?.mockModeEnabled ?? false) : false;

    const activeProviderMode: ProducerEngineSettings['activeProviderMode'] = paidLyria4Enabled
      ? 'lyria_paid_live'
      : mockModeEnabled
      ? 'mock_qa_sandbox'
      : 'safe_standby';

    return {
      mockModeEnabled,
      paidLyria4Enabled,
      activeProviderMode,
      updatedAt: stored?.updatedAt || new Date().toISOString(),
      updatedBy: stored?.updatedBy || 'system_safe_default',
    };
  }

  updateEngineSettings(input: {
    mockModeEnabled: boolean;
    updatedBy: string;
  }): { ok: true; settings: ProducerEngineSettings } | { ok: false; error: string } {
    if (input.mockModeEnabled && !this.isMockTestModeAllowed()) {
      return {
        ok: false,
        error:
          'لا يمكن تفعيل وضع اختبار الواجهات Mock في بيئة الإنتاج أو أثناء تفعيل Google Lyria 4 المدفوع.',
      };
    }

    const nowIso = new Date().toISOString();
    engineSettingsStore.set('default', {
      mockModeEnabled: Boolean(input.mockModeEnabled),
      updatedAt: nowIso,
      updatedBy: input.updatedBy,
    });
    return { ok: true, settings: this.getEngineSettings() };
  }

  isOneTimeTestEnforced(): boolean {
    // Hard 1-call cap is ENFORCED by default unless LYRIA_4_UNLIMITED_PAID === 'true' is explicitly set
    return process.env.LYRIA_4_UNLIMITED_PAID !== 'true';
  }

  getOneTimeTestState(): OneTimeTestGuardState {
    const enforced = this.isOneTimeTestEnforced();
    const stored = oneTimeTestStore.get('default');
    const maxCalls = 1;
    const callsUsed = stored ? Math.max(0, Number(stored.callsUsed || 0)) : 0;
    const armed = Boolean(stored?.armed && stored.status === 'armed' && callsUsed < maxCalls);
    const status: OneTimeTestGuardState['status'] = armed
      ? 'armed'
      : stored?.status === 'consumed'
      ? 'consumed'
      : 'locked';

    return {
      enforced,
      status,
      armed,
      maxCalls,
      callsUsed,
      remainingCalls: armed ? Math.max(0, maxCalls - callsUsed) : 0,
      totalPaidCallsAllTime: stored ? Math.max(0, Number(stored.totalPaidCallsAllTime || 0)) : 0,
      targetModel: stored?.targetModel || 'lyria-4',
      armedBy: stored?.armedBy,
      armedAt: stored?.armedAt,
      lastConsumedJobId: stored?.lastConsumedJobId,
      lastConsumedAt: stored?.lastConsumedAt,
      lastConsumedModel: stored?.lastConsumedModel,
      reasonAr:
        stored?.reasonAr ||
        (status === 'locked'
          ? 'مقفل افتراضياً: يتطلب موافقة صريحة من المستخدم لتسليح استدعاء واحد فقط (One-Time Test).'
          : status === 'consumed'
          ? 'تم استهلاك استدعاء التجربة الواحدة (1/1) وإقفال الحارس تلقائياً لمنع أي تكلفة إضافية.'
          : 'مسلّح لاستدعاء مدفوع واحد فقط (0/1) وسيُقفل تلقائياً فور إرسال الطلب.'),
    };
  }

  armOneTimeTest(input: {
    approvedBy: string;
    confirmSinglePaidCall: boolean;
    targetModel?: LyriaModelId;
    reasonAr?: string;
  }): { ok: true; state: OneTimeTestGuardState } | { ok: false; code: string; error: string } {
    if (!input.confirmSinglePaidCall) {
      return {
        ok: false,
        code: 'EXPLICIT_CONFIRMATION_REQUIRED',
        error: 'يجب تأكيد الموافقة الصريحة (confirmSinglePaidCall: true) قبل تفعيل وضع التجربة الواحدة.',
      };
    }

    if (!this.isPaidGateEnabled()) {
      return {
        ok: false,
        code: 'LYRIA_PAID_ACTIVATION_REQUIRED',
        error:
          'لا يمكن تفعيل وضع التجربة الواحدة (One-Time Test) حالياً لأن LYRIA_4_PAID_ENABLED غير مفعّل (false). لن يتم تغيير إعدادات الدفع أو استهلاك أي رصيد دون موافقتك.',
      };
    }

    if (!this.isGeminiKeyConfigured()) {
      return {
        ok: false,
        code: 'LYRIA_AUTH_FAILED',
        error: 'مفتاح GEMINI_API_KEY غير مهيأ على الخادم.',
      };
    }

    const prev = oneTimeTestStore.get('default');
    const nowIso = new Date().toISOString();
    const targetModel: LyriaModelId = input.targetModel || 'lyria-4';

    oneTimeTestStore.set('default', {
      status: 'armed',
      armed: true,
      maxCalls: 1,
      callsUsed: 0,
      totalPaidCallsAllTime: prev ? Math.max(0, Number(prev.totalPaidCallsAllTime || 0)) : 0,
      targetModel,
      armedBy: input.approvedBy,
      armedAt: nowIso,
      lastConsumedJobId: prev?.lastConsumedJobId,
      lastConsumedAt: prev?.lastConsumedAt,
      lastConsumedModel: prev?.lastConsumedModel,
      reasonAr:
        input.reasonAr ||
        `تم تسليح وضع One-Time Test بواسطة ${input.approvedBy} لاستدعاء واحد فقط على ${targetModel} بدون أي إعادة محاولة تلقائية.`,
    });

    return { ok: true, state: this.getOneTimeTestState() };
  }

  disarmOneTimeTest(actor: string): { ok: true; state: OneTimeTestGuardState } {
    const prev = oneTimeTestStore.get('default');
    oneTimeTestStore.set('default', {
      status: 'locked',
      armed: false,
      maxCalls: 1,
      callsUsed: prev?.callsUsed || 0,
      totalPaidCallsAllTime: prev ? Math.max(0, Number(prev.totalPaidCallsAllTime || 0)) : 0,
      targetModel: prev?.targetModel || 'lyria-4',
      armedBy: prev?.armedBy,
      armedAt: prev?.armedAt,
      lastConsumedJobId: prev?.lastConsumedJobId,
      lastConsumedAt: prev?.lastConsumedAt,
      lastConsumedModel: prev?.lastConsumedModel,
      reasonAr: `تم إقفال وضع One-Time Test يدوياً بواسطة ${actor}.`,
    });
    return { ok: true, state: this.getOneTimeTestState() };
  }

  /**
   * Synchronous atomic reservation executed BEFORE any outbound paid API request.
   * Immediately consumes the single One-Time Test slot (0 remaining) so concurrent
   * clicks, timeouts, or upstream errors can NEVER trigger a second paid request.
   * Returns a cloned snapshot of the previous record so unbilled rejections
   * (e.g. 429 Free Tier / 401 Auth / PROHIBITED_CONTENT where mayHaveExecutedUpstream === false)
   * can safely roll back without burning the user's authorized slot.
   */
  private reservePaidExecutionSlot(
    jobId: string,
    modelId: LyriaModelId
  ): PersistedOneTimeTestRecord | null {
    const prev = oneTimeTestStore.get('default');
    const prevSnapshot: PersistedOneTimeTestRecord | null = prev ? { ...prev } : null;
    const nowIso = new Date().toISOString();
    const enforced = this.isOneTimeTestEnforced();

    if (enforced) {
      if (!prev || prev.status === 'locked') {
        throw new LyriaGateError(
          'LYRIA_ONE_TIME_TEST_REQUIRED',
          'وضع الحماية (One-Time Test) مقفل: يلزم موافقة صريحة لتسليح استدعاء تجريبي واحد فقط قبل إرسال أي طلب مدفوع إلى Google Lyria.',
          false,
          false
        );
      }
      if (!prev.armed || prev.status === 'consumed' || prev.callsUsed >= prev.maxCalls) {
        throw new LyriaGateError(
          'LYRIA_ONE_TIME_TEST_EXHAUSTED',
          'تم استهلاك الحد الأقصى لوضع التجربة الواحدة (1/1 استدعاء). تم إقفال الاستدعاءات المدفوعة تلقائياً لحماية رصيدك.',
          false,
          false
        );
      }
      if (prev.targetModel && modelId !== prev.targetModel) {
        throw new LyriaGateError(
          'LYRIA_MODEL_UNAVAILABLE',
          `التفويض المعتمد لمرة واحدة محصور حصرياً بالنموذج ${prev.targetModel} ولا يُسمح بالتبديل إلى ${modelId}.`,
          false,
          false
        );
      }

      // Atomic consumption BEFORE upstream HTTP dispatch — immediately closes both One-Time guard & single-operation paid gate
      oneTimeTestStore.set('default', {
        ...prev,
        status: 'consumed',
        armed: false,
        authorizedForSingleOperation: false,
        callsUsed: prev.callsUsed + 1,
        totalPaidCallsAllTime: Math.max(0, Number(prev.totalPaidCallsAllTime || 0)) + 1,
        lastConsumedJobId: jobId,
        lastConsumedAt: nowIso,
        lastConsumedModel: modelId,
        reasonAr: `تم استهلاك استدعاء التجربة الواحدة (${jobId}) على ${modelId} وإقفال الحارس وبوابة الدفع تلقائياً.`,
      });
      return prevSnapshot;
    }

    // Even when LYRIA_4_UNLIMITED_PAID=true, still audit-count every paid call
    oneTimeTestStore.set('default', {
      status: prev?.status || 'locked',
      armed: Boolean(prev?.armed),
      maxCalls: prev?.maxCalls || 1,
      callsUsed: prev?.callsUsed || 0,
      totalPaidCallsAllTime: Math.max(0, Number(prev?.totalPaidCallsAllTime || 0)) + 1,
      targetModel: modelId,
      armedBy: prev?.armedBy,
      armedAt: prev?.armedAt,
      lastConsumedJobId: jobId,
      lastConsumedAt: nowIso,
      lastConsumedModel: modelId,
      reasonAr: prev?.reasonAr,
    });
    return prevSnapshot;
  }

  /**
   * Restores the exact pre-reservation One-Time Test snapshot ONLY when Google Lyria
   * rejected the request before billing/execution (`mayHaveExecutedUpstream === false`).
   */
  private rollbackUnbilledReservation(previousSnapshot: PersistedOneTimeTestRecord | null): void {
    if (!previousSnapshot) return;
    oneTimeTestStore.set('default', {
      ...previousSnapshot,
      reasonAr:
        previousSnapshot.reasonAr ||
        'تمت استعادة فتحة One-Time Test تلقائياً لأن الطلب رُفض قبل التنفيذ دون احتساب أي تكلفة ($0.00).',
    });
  }

  getModelCapability(modelId: LyriaModelId = 'lyria-4'): LyriaModelCapability {
    return VERIFIED_LYRIA_MODELS.find((m) => m.modelId === modelId) || VERIFIED_LYRIA_MODELS[0];
  }

  getProviderCapabilities(activeModel: LyriaModelId = 'lyria-4'): LyriaProviderCapabilitiesSnapshot {
    const paidGateEnabled = this.isPaidGateEnabled();
    const geminiKeyConfigured = this.isGeminiKeyConfigured();
    const oneTimeTest = this.getOneTimeTestState();
    const liveExecutionReady =
      paidGateEnabled &&
      geminiKeyConfigured &&
      (!oneTimeTest.enforced || (oneTimeTest.armed && oneTimeTest.remainingCalls > 0));
    const mockTestModeAllowed = this.isMockTestModeAllowed();
    const engineSettings = this.getEngineSettings();

    const activationNoticeAr = liveExecutionReady
      ? oneTimeTest.enforced
        ? `محرك Google Lyria 4 مسلّح في وضع التجربة الواحدة (One-Time Test: ${oneTimeTest.remainingCalls}/${oneTimeTest.maxCalls} متبقٍ) بدون إعادة محاولة تلقائية.`
        : 'محرك Google Lyria 4 مفعّل وجاهز للإنتاج الغنائي الفعلي عبر v1beta Interactions API (بدون إعادة محاولة تلقائية).'
      : paidGateEnabled && oneTimeTest.enforced && !oneTimeTest.armed
      ? oneTimeTest.status === 'consumed'
        ? 'تم استهلاك استدعاء التجربة الواحدة (1/1) وأُقفل الحارس تلقائياً لحماية رصيدك.'
        : 'تم تفعيل LYRIA_4_PAID_ENABLED لكن حارس التجربة الواحدة (One-Time Test) مقفل بانتظار موافقتك الصريحة لتسليح استدعاء واحد فقط.'
      : engineSettings.mockModeEnabled
      ? 'وضع اختبار الواجهات وحالات النظام (Mock QA — التكلفة $0): بدون تشغيل أي صوت تجريبي أو نغمات اصطناعية، ومع إبقاء Google Lyria 4 المدفوع مقفلاً.'
      : 'لم يتم تفعيل محرك الغناء المدفوع بعد (LYRIA_4_PAID_ENABLED=false). تُحفظ طلباتك وبرومبتات الإنتاج الـ ١٣ جاهزة للتنفيذ الفوري دون استهلاك أي رصيد ودون تشغيل أي صوت اصطناعي بديل.';

    return {
      providerId: 'google_lyria',
      activeModel,
      fallbackModel: 'lyria-3.5',
      paidGateEnabled,
      geminiKeyConfigured,
      liveExecutionReady,
      mockTestModeAllowed,
      mockModeEnabled: engineSettings.mockModeEnabled,
      engineSettings,
      oneTimeTest,
      retryPolicy: LYRIA_RETRY_POLICY,
      activationNoticeAr,
      models: VERIFIED_LYRIA_MODELS,
      checkedAt: new Date().toISOString(),
    };
  }

  /**
   * Zero-Spend ($0) Production Preflight Check:
   * Strictly calls read-only GET /v1beta/models metadata endpoints — NEVER calls
   * POST /v1beta/interactions or any music/text generation endpoint and NEVER modifies payment settings.
   */
  async runZeroSpendPreflight(): Promise<LyriaPreflightReport> {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    const apiKeyConfigured = this.isGeminiKeyConfigured();
    const paidGateEnabled = this.isPaidGateEnabled();
    const oneTimeTest = this.getOneTimeTestState();

    let lyria4HttpStatus: number | null = null;
    let lyria4VisibleInCatalog = false;
    let lyria35HttpStatus: number | null = null;
    let lyria35VisibleInCatalog = false;
    const listedLyriaModels: string[] = [];
    let probeNoteAr = 'لم يُنفذ الفحص لأن مفتاح GEMINI_API_KEY غير مهيأ على الخادم.';

    if (apiKeyConfigured) {
      const fetchJsonStatus = async (url: string) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10_000);
        try {
          const resp = await fetch(url, {
            method: 'GET',
            headers: {
              'x-goog-api-key': apiKey,
              'User-Agent': 'aistudio-build',
            },
            signal: controller.signal,
          });
          const body = await resp.json().catch(() => null);
          return { status: resp.status, ok: resp.ok, body };
        } finally {
          clearTimeout(timer);
        }
      };

      try {
        const [m4, m35, listRes] = await Promise.all([
          fetchJsonStatus('https://generativelanguage.googleapis.com/v1beta/models/lyria-4'),
          fetchJsonStatus('https://generativelanguage.googleapis.com/v1beta/models/lyria-3.5'),
          fetchJsonStatus('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100'),
        ]);

        lyria4HttpStatus = m4.status;
        lyria4VisibleInCatalog = m4.ok && m4.body?.name === 'models/lyria-4';
        lyria35HttpStatus = m35.status;
        lyria35VisibleInCatalog = m35.ok && m35.body?.name === 'models/lyria-3.5';

        if (listRes.ok && Array.isArray(listRes.body?.models)) {
          for (const item of listRes.body.models) {
            const name = String(item?.name || '');
            if (name.toLowerCase().includes('lyria')) {
              listedLyriaModels.push(name);
            }
          }
        }

        if (lyria4VisibleInCatalog) {
          probeNoteAr =
            'فحص GET /v1beta/models/lyria-4 نجح بـ HTTP 200 (صفر تكلفة): المفتاح صالح والنموذج lyria-4 ظاهر في كتالوج Gemini API. تنبيه مهم: فحص القراءة فقط لا يتحقق من تفعيل طبقة الفوترة المدفوعة (Paid Tier) على مشروع Google Cloud، والتي تُفحص فقط عند أول طلب فعلي على /v1beta/interactions.';
        } else {
          probeNoteAr = `فحص GET /v1beta/models/lyria-4 أعاد HTTP ${lyria4HttpStatus ?? 'error'}: تحقق من صلاحية مفتاح GEMINI_API_KEY أو تفعيل API على المشروع.`;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        probeNoteAr = `تعذر الوصول إلى نقطة فحص النماذج Read-Only: ${msg.slice(0, 140)}`;
      }
    }

    const blockersAr: string[] = [];
    if (!apiKeyConfigured) {
      blockersAr.push('مفتاح GEMINI_API_KEY غير مهيأ في متغيرات البيئة.');
    }
    if (apiKeyConfigured && !lyria4VisibleInCatalog) {
      blockersAr.push(`النموذج models/lyria-4 غير ظاهر لمفتاح API الحالي (HTTP ${lyria4HttpStatus ?? 'err'}).`);
    }
    if (!paidGateEnabled) {
      blockersAr.push('بوابة الحماية المالية LYRIA_4_PAID_ENABLED متوقفة (false) بانتظار موافقتك الصريحة.');
    }
    if (oneTimeTest.enforced && !oneTimeTest.armed) {
      blockersAr.push(
        oneTimeTest.status === 'consumed'
          ? 'حارس التجربة الواحدة (One-Time Test) مستهلك (1/1) ومقفل تلقائياً.'
          : 'حارس التجربة الواحدة (One-Time Test) مقفل افتراضياً بانتظار موافقتك لتسليح استدعاء واحد فقط.'
      );
    }

    const readyForFirstRealProduction =
      apiKeyConfigured && lyria4VisibleInCatalog && paidGateEnabled && (!oneTimeTest.enforced || oneTimeTest.armed);

    return {
      zeroSpendConfirmed: true,
      checkedAt: new Date().toISOString(),
      confirmedModelId: 'lyria-4',
      confirmedModelDisplayName: 'Lyria 4 (version 4.0)',
      apiVersion: 'v1beta',
      endpointUrl: 'https://generativelanguage.googleapis.com/v1beta/interactions',
      sdkMethod: 'new GoogleGenAI({ apiKey, apiVersion: "v1beta" }).interactions.create({ model: "lyria-4", input, store: true })',
      officialDocsUrls: {
        musicGenerationGuide: 'https://ai.google.dev/gemini-api/docs/music-generation',
        lyria4ModelReference: 'https://ai.google.dev/gemini-api/docs/models/lyria-4',
        geminiApiPricing: 'https://ai.google.dev/gemini-api/docs/pricing',
      },
      apiKeyConfigured,
      paidGateEnvVar: 'LYRIA_4_PAID_ENABLED',
      paidGateEnabled,
      catalogProbe: {
        executed: apiKeyConfigured,
        zeroCostReadOnly: true,
        lyria4HttpStatus,
        lyria4VisibleInCatalog,
        lyria35HttpStatus,
        lyria35VisibleInCatalog,
        listedLyriaModels,
        billingTierVerifiedWithoutSpend: false,
        probeNoteAr,
      },
      arabicLyricsAndVocals: {
        customUserLyricsAcceptedInPrompt: true,
        producesVocalsNotInstrumentalOnly: true,
        officiallyListedCoreLanguages: [
          'English',
          'Spanish',
          'French',
          'Italian',
          'Portuguese',
          'Japanese',
        ],
        arabicDocumentationStatusAr:
          'يدعم Lyria 4 توليد غناء كامل بكلمات يكتبها المستخدم داخل النص (وليس موسيقى آلية فقط)، ويعيد ملف الصوت مع نص الكلمات المغناة (output_text). إلا أن وثائق Google الرسمية تُدرج 6 لغات أساسية موثّقة لترجمة/نطق الكلمات (الإنجليزية، الإسبانية، الفرنسية، الإيطالية، البرتغالية، اليابانية) ولا تُدرج العربية ضمن القائمة الموثّقة رسمياً — لذا يتطلب التأكد من جودة النطق العربي/الشيلة الخليجية تجربة واحدة فعلية.',
        empiricallyVerifiedOnProjectKey: false,
      },
      expectedPricing: {
        lyria4PerRequestUsd: 0.1,
        lyria35PerRequestUsd: 0.08,
        lyria3ClipPerRequestUsd: 0.04,
        billingUnitAr: 'سعر ثابت لكل طلب توليد أو جولة تعديل (وليس بالتوكن) — طبقة Paid Tier فقط',
        pricingNoteAr:
          'التكلفة المتوقعة لاستدعاء واحد على lyria-4 هي $0.10 (10 سنتات تقريباً) لكل طلب كامل (45 ثانية حتى 5 دقائق)، وكل جولة تعديل إضافية تُحتسب كطلب جديد ($0.10).',
      },
      callControl: {
        oneTimeTest,
        retryPolicy: LYRIA_RETRY_POLICY,
      },
      readyForFirstRealProduction,
      blockersAr,
      nextStepAr: readyForFirstRealProduction
        ? 'المشروع مسلّح وجاهز لتنفيذ استدعاء واحد فقط على lyria-4 بدون إعادة محاولة تلقائية.'
        : 'المشروع مهيأ برمجياً وآمن ($0): عند موافقتك الصريحة نفعّل LYRIA_4_PAID_ENABLED=true ونسلّح وضع One-Time Test (1 استدعاء فقط بتكلفة متوقعة $0.10) للتحقق الفعلي من الفوترة وجودة الغناء العربي.',
    };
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

  private async invokeSingleModel(
    modelId: LyriaModelId,
    req: LyriaExecutionRequest,
    fallbackUsed: boolean
  ): Promise<LyriaExecutionResponse> {
    const cap = this.getModelCapability(modelId);

    if (req.previousInteractionId && !cap.supportsMultiTurnEditing) {
      throw new LyriaGateError(
        'UNSUPPORTED_MULTI_TURN_MODEL',
        `النموذج ${modelId} لا يدعم التعديل متعدد الجولات عبر previous_interaction_id.`,
        false,
        false
      );
    }

    if (req.instrumentalReferenceAudio) {
      if (!cap.supportsInstrumentalReferenceAudio) {
        throw new LyriaGateError(
          'VOCAL_REFERENCE_PROHIBITED',
          `النموذج ${modelId} لا يدعم الإدخال الصوتي المرجعي.`,
          false,
          false
        );
      }
      if (!req.instrumentalReferenceAudio.confirmedInstrumentalOnly) {
        throw new LyriaGateError(
          'VOCAL_REFERENCE_PROHIBITED',
          'يسمح Google Lyria 4 برفع مقاطع موسيقية آلية فقط بدون غناء؛ المقاطع التي تحتوي على أصوات غنائية تُرفض رسمياً.',
          false,
          false
        );
      }
    }

    const client = this.getBetaClient();
    let inputPayload: unknown = req.promptEn;

    if (req.instrumentalReferenceAudio) {
      const refBuf = Buffer.from(req.instrumentalReferenceAudio.base64, 'base64');
      if (refBuf.length < 4096 || refBuf.length > 14 * 1024 * 1024) {
        throw new LyriaGateError(
          'LYRIA_INVALID_AUDIO_OUTPUT',
          'حجم المقطع الصوتي المرجعي الآلي يجب أن يكون بين 4 كيلوبايت و 14 ميجابايت.',
          false,
          false
        );
      }
      const normalizedMime = normalizeInstrumentalAudioMime(
        req.instrumentalReferenceAudio.mimeType,
        req.instrumentalReferenceAudio.fileName
      );
      if (!normalizedMime) {
        throw new LyriaGateError(
          'LYRIA_INVALID_AUDIO_OUTPUT',
          'صيغة المرجع الصوتي الآلي غير مدعومة — يقبل Google Lyria 4 صيغة MP3 أو WAV فقط.',
          false,
          false
        );
      }

      const modeDirective =
        req.instrumentalReferenceAudio.referenceMode === 'timeline_locked'
          ? 'TIMELINE-LOCKED INSTRUMENTAL REFERENCE: Keep this uploaded instrumental progression locked on its exact musical timeline and arrange the Saudi/Gulf vocals and percussion cleanly around it.\n\n'
          : 'INSTRUMENTAL STYLE REFERENCE: Use this uploaded instrumental audio as a style, rhythmic groove, and acoustic texture reference for the arrangement below.\n\n';
      const combinedTextPrompt = `${modeDirective}${req.promptEn}`;

      if (refBuf.length > 1_500_000) {
        const uploaded = await client.files.upload({
          file: new Blob([new Uint8Array(refBuf)], { type: normalizedMime }),
          config: { mimeType: normalizedMime },
        });
        if (!uploaded.uri) {
          throw new LyriaGateError(
            'LYRIA_UPSTREAM_FAILED',
            'تعذر رفع المقطع المرجعي الآلي إلى Google Files API.',
            false,
            false
          );
        }
        const refMimeType =
          uploaded.mimeType === 'audio/mpeg' || uploaded.mimeType === 'audio/wav'
            ? uploaded.mimeType
            : normalizedMime;
        inputPayload = [
          { type: 'text', text: combinedTextPrompt },
          { type: 'audio', uri: uploaded.uri, mime_type: refMimeType },
        ];
      } else {
        inputPayload = [
          { type: 'text', text: combinedTextPrompt },
          {
            type: 'audio',
            data: req.instrumentalReferenceAudio.base64,
            mime_type: normalizedMime,
          },
        ];
      }
    }

    const payload: Record<string, unknown> = {
      model: modelId,
      input: inputPayload,
      store: cap.supportsMultiTurnEditing,
    };

    if (req.previousInteractionId && cap.supportsMultiTurnEditing) {
      payload.previous_interaction_id = req.previousInteractionId;
    }

    if (req.preferredFormat === 'wav' && cap.outputFormats.includes('audio/wav')) {
      payload.response_format = { type: 'audio', mime_type: 'audio/wav' };
    }

    try {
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
                content?: Array<{ type?: string; data?: string; mime_type?: string; text?: string }>;
              }>;
            }>;
          };
        }
      ).interactions.create(payload)) as {
        id?: string;
        status?: string;
        output_audio?: { data?: string; mime_type?: string };
        output_text?: string;
        steps?: Array<{
          type?: string;
          content?: Array<{ type?: string; data?: string; mime_type?: string; text?: string }>;
        }>;
      };

      // Extract real audio from `output_audio`, or fall back to inspecting `steps` model_output blocks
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
        throw new LyriaGateError(
          'LYRIA_UPSTREAM_FAILED',
          `لم يُرجع محرك Google Lyria ملفاً صوتياً حقيقياً (الحالة: ${interaction.status || 'unknown'}).`,
          false,
          true
        );
      }

      const mimeType: 'audio/mpeg' | 'audio/wav' =
        rawMimeType === 'audio/wav' ? 'audio/wav' : 'audio/mpeg';
      const audioBuffer = Buffer.from(audioData, 'base64');

      const validation = validateGenuineLyriaAudioBuffer(audioBuffer, mimeType);
      if (!validation.valid) {
        throw new LyriaGateError('LYRIA_INVALID_AUDIO_OUTPUT', validation.reasonAr, false, true);
      }

      const realDurationSec = estimateRealAudioDurationSec(audioBuffer, mimeType);

      return {
        ok: true,
        modelId,
        providerInteractionId: interaction.id,
        audioBuffer,
        mimeType,
        extension: mimeType === 'audio/wav' ? 'wav' : 'mp3',
        sungLyricsTranscript: interaction.output_text?.trim() || undefined,
        estimatedCostUsd: cap.estimatedCostPerCallUsd,
        isTrueLyriaAudio: true,
        isMockTest: false,
        providerFallbackUsed: fallbackUsed,
        durationSecHint: realDurationSec,
      };
    } catch (err: unknown) {
      if (err instanceof LyriaGateError) throw err;
      const msg = err instanceof Error ? err.message : String(err);

      if (/PROHIBITED_CONTENT|SAFETY|BLOCKED/i.test(msg)) {
        throw new LyriaGateError(
          'LYRIA_CONTENT_REJECTED',
          `رفض محرك Google Lyria الطلب بسبب سياسة المحتوى (PROHIBITED_CONTENT): ${msg.slice(0, 160)}`,
          false,
          false
        );
      }
      if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
        throw new LyriaGateError(
          'LYRIA_QUOTA_EXHAUSTED',
          'تم استنفاد حصة Gemini API أو أن المفتاح الحالي على الطبقة المجانية (429 RESOURCE_EXHAUSTED). يتطلب Lyria مفتاحاً مرتبطاً بحساب فوترة مدفوع.',
          false,
          false
        );
      }
      if (/API_KEY_INVALID|401|UNAUTHENTICATED/i.test(msg)) {
        throw new LyriaGateError(
          'LYRIA_AUTH_FAILED',
          'مفتاح GEMINI_API_KEY غير صالح أو غير مصرح له (401/API_KEY_INVALID). يرجى التحقق من المفتاح في إعدادات الأسرار.',
          false,
          false
        );
      }
      const isModelUnavailable =
        /404|not found|not supported|permission_denied|403|model.*unavailable/i.test(msg);
      const isTransient = /500|502|503|504|timeout|overloaded|unavailable/i.test(msg);

      if (isModelUnavailable) {
        throw new LyriaGateError(
          'LYRIA_MODEL_UNAVAILABLE',
          `النموذج ${modelId} غير متاح حالياً لصلاحيات المشروع (403/404): ${msg.slice(0, 160)}`,
          false,
          false
        );
      }

      throw new LyriaGateError(
        isTransient ? 'LYRIA_UPSTREAM_TRANSIENT' : 'LYRIA_UPSTREAM_FAILED',
        `تعذر إتمام التوليد عبر Google Lyria: ${msg.slice(0, 180)}`,
        false,
        true // Never blindly auto-retry a paid request that may have already been accepted upstream
      );
    }
  }

  async execute(req: LyriaExecutionRequest): Promise<LyriaExecutionResponse> {
    if (!this.isPaidGateEnabled() || !this.isGeminiKeyConfigured()) {
      throw new LyriaGateError(
        'LYRIA_PAID_ACTIVATION_REQUIRED',
        'لم يتم إنتاج الأغنية بعد. يرجى التحقق من تفعيل محرك الغناء (LYRIA_4_PAID_ENABLED=true) ومفتاح Gemini API المدفوع.',
        false,
        false
      );
    }

    // Atomic 1-call One-Time Test reservation BEFORE any outbound paid request.
    // Guarantees maxAttempts = 1: ZERO automatic paid retries and ZERO automatic fallback to another paid model.
    const auditJobId = req.jobId || `lyria_exec_${Date.now().toString(36)}`;
    const previousGuardSnapshot = this.reservePaidExecutionSlot(auditJobId, req.modelId);

    try {
      // Strictly single upstream invocation — never auto-retry and never auto-fallback to lyria-3.5
      return await this.invokeSingleModel(req.modelId, req, false);
    } catch (err) {
      // If upstream rejected BEFORE execution/billing (e.g. 429 Free Tier, 401 Auth, PROHIBITED_CONTENT),
      // restore the One-Time Test slot so the user's authorized 1-call slot is not lost on $0 rejections.
      if (err instanceof LyriaGateError && err.mayHaveExecutedUpstream === false) {
        this.rollbackUnbilledReservation(previousGuardSnapshot);
      }
      throw err;
    }
  }
}

export const lyriaProviderAdapter = new LyriaProviderAdapter();
export const mockLyriaTestAdapter = new MockLyriaTestAdapter();
