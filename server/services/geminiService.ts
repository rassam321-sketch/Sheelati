import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import {
  createStructuredJsonInteraction,
  DEFAULT_GEMINI_TEXT_MODEL,
  GeminiTextApiError,
} from './geminiTextClient';
import {
  segmentLyricsForFullVocalSynthesis,
  stripStructuralLabelsFromArabicLyrics,
} from './arabicLyricsEngine';
import {
  resolveVoiceProfileStrict,
  STANDARDIZED_VOICE_PROFILES,
} from './voiceProfileEngine';

export type VocalSynthesisErrorCode =
  | 'GEMINI_API_KEY_MISSING'
  | 'QUOTA_EXCEEDED'
  | 'VOICE_PROFILE_UNSUPPORTED'
  | 'VOICE_PROFILE_NOT_FOUND'
  | 'EMPTY_AUDIO'
  | 'TTS_FAILED';

export class VocalSynthesisError extends Error {
  readonly code: VocalSynthesisErrorCode;
  readonly httpStatus: number;

  constructor(code: VocalSynthesisErrorCode, message: string, httpStatus = 502) {
    super(message);
    this.name = 'VocalSynthesisError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new VocalSynthesisError(
      'GEMINI_API_KEY_MISSING',
      'GEMINI_API_KEY_MISSING',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Dedicated v1beta client for Gemini 3.8 TTS (required for speechMetadata / speechConfig)
let cachedTtsAi: GoogleGenAI | null = null;
function getTtsGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new VocalSynthesisError(
      'GEMINI_API_KEY_MISSING',
      'GEMINI_API_KEY_MISSING',
      503
    );
  }
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
}

export interface ArtistVoicePreset {
  id: string;
  voiceName: string | null;
  style: string;
  sampleLineAr: string;
  availableInHybridTts: boolean;
}

/**
 * Derived directly from the SINGLE authoritative registry in voiceProfileEngine.ts.
 * Includes legacy shorthand aliases mapped to active profiles only.
 */
export const ARTIST_VOICE_PRESETS: Record<string, ArtistVoicePreset> = (() => {
  const map: Record<string, ArtistVoicePreset> = {};
  for (const profile of STANDARDIZED_VOICE_PROFILES) {
    const hybrid = profile.providerVoiceMapping.sheelati_hybrid_vocal_dsp;
    const preset: ArtistVoicePreset = {
      id: profile.voiceId,
      voiceName: hybrid.geminiVoiceName,
      style: hybrid.stylePromptEn,
      sampleLineAr: profile.sampleLineAr,
      availableInHybridTts:
        profile.availabilityStatus === 'active' && Boolean(hybrid.geminiVoiceName),
    };
    map[profile.voiceId] = preset;
    for (const alias of profile.legacyAliases || []) {
      map[alias] = preset;
    }
  }
  return map;
})();

/**
 * Priority 4: Strips ALL structural labels (including diacritized variants like "لَازِمَةْ:")
 * WITHOUT truncating the user's lyrics!
 */
export function cleanLyricsForSinging(rawLyrics: string): string {
  const stripped = stripStructuralLabelsFromArabicLyrics(rawLyrics);
  if (!stripped.cleanedLyrics.trim()) {
    return '';
  }
  return stripped.cleanedLyrics.trim();
}

export interface SynthesizedVocalEntry {
  vocalId: string;
  buffer: Buffer;
  durationSec: number;
  voiceProfileId: string;
  lyricsPreservedChars: number;
  lyricsTruncated: false;
  chunkCount: number;
  createdAt: number;
  expiresAt: number;
}

const vocalByIdCache = new Map<string, SynthesizedVocalEntry>();
const vocalByHashCache = new Map<string, string>();
const inFlightSyntheses = new Map<string, Promise<SynthesizedVocalEntry>>();
const MAX_CACHED_VOCALS = 60;
const VOCAL_TTL_MS = 45 * 60 * 1000;

function parsePcmWavInfo(wavBuffer: Buffer): {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  pcmData: Buffer;
} | null {
  if (!wavBuffer || wavBuffer.length < 44) return null;
  if (
    wavBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
    wavBuffer.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return null;
  }

  let offset = 12;
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ') {
      channels = wavBuffer.readUInt16LE(offset + 10);
      sampleRate = wavBuffer.readUInt32LE(offset + 12);
      bitsPerSample = wavBuffer.readUInt16LE(offset + 22);
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, wavBuffer.length - dataOffset);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || dataSize <= 0) return null;
  return {
    sampleRate,
    channels,
    bitsPerSample,
    pcmData: wavBuffer.subarray(dataOffset, dataOffset + dataSize),
  };
}

/**
 * Concatenates multiple PCM WAV chunks cleanly with natural poetic stanza pauses (380ms)
 * so complete multi-stanza Arabic poems are synthesized without truncation.
 */
export function concatenateWavBuffersWithPauses(
  wavBuffers: Buffer[],
  pauseMs = 380
): Buffer {
  if (wavBuffers.length === 0) {
    throw new VocalSynthesisError('EMPTY_AUDIO', 'لم يتم إرجاع أي مقاطع صوتية صالحة.', 502);
  }
  if (wavBuffers.length === 1) {
    return wavBuffers[0];
  }

  const parsedChunks = wavBuffers
    .map((b) => parsePcmWavInfo(b))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  if (parsedChunks.length === 0) {
    return wavBuffers[0];
  }

  const { sampleRate, channels, bitsPerSample } = parsedChunks[0];
  const bytesPerSample = bitsPerSample / 8;
  const pauseFrames = Math.floor((pauseMs / 1000) * sampleRate);
  const pauseBuffer = Buffer.alloc(pauseFrames * channels * bytesPerSample);

  const pieces: Buffer[] = [];
  parsedChunks.forEach((chunk, idx) => {
    pieces.push(chunk.pcmData);
    if (idx < parsedChunks.length - 1) {
      pieces.push(pauseBuffer);
    }
  });

  const combinedPcm = Buffer.concat(pieces);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + combinedPcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  header.writeUInt16LE(channels * bytesPerSample, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(combinedPcm.length, 40);

  return Buffer.concat([header, combinedPcm]);
}

function estimateWavDurationSec(wavBuffer: Buffer): number {
  if (!wavBuffer || wavBuffer.length < 44) return 0;
  try {
    const byteRate = wavBuffer.readUInt32LE(28);
    if (byteRate > 0) {
      return Math.max(1, (wavBuffer.length - 44) / byteRate);
    }
  } catch {
    // ignore
  }
  return Math.max(1, (wavBuffer.length - 44) / (24000 * 2));
}

function pruneVocalCache() {
  const now = Date.now();
  for (const [id, entry] of vocalByIdCache.entries()) {
    if (entry.expiresAt < now) {
      vocalByIdCache.delete(id);
    }
  }
  for (const [hash, id] of vocalByHashCache.entries()) {
    if (!vocalByIdCache.has(id)) {
      vocalByHashCache.delete(hash);
    }
  }
  while (vocalByIdCache.size >= MAX_CACHED_VOCALS) {
    const oldestKey = vocalByIdCache.keys().next().value;
    if (!oldestKey) break;
    vocalByIdCache.delete(oldestKey);
  }
}

export function getCachedVocalStem(vocalId?: string): SynthesizedVocalEntry | null {
  if (!vocalId) return null;
  const entry = vocalByIdCache.get(vocalId);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    vocalByIdCache.delete(vocalId);
    return null;
  }
  return entry;
}

export function storeManualVocalStem(
  buffer: Buffer,
  voiceProfileId = 'male_deep_powerful'
): SynthesizedVocalEntry {
  pruneVocalCache();
  const now = Date.now();
  const entry: SynthesizedVocalEntry = {
    vocalId: `voc_${crypto.randomBytes(6).toString('hex')}`,
    buffer,
    durationSec: Number(estimateWavDurationSec(buffer).toFixed(2)),
    voiceProfileId,
    lyricsPreservedChars: 0,
    lyricsTruncated: false,
    chunkCount: 1,
    createdAt: now,
    expiresAt: now + VOCAL_TTL_MS,
  };
  vocalByIdCache.set(entry.vocalId, entry);
  return entry;
}

function classifyGeminiTtsError(err: unknown): VocalSynthesisError {
  if (err instanceof VocalSynthesisError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  const status = Number((err as { status?: number; statusCode?: number })?.status || (err as { statusCode?: number })?.statusCode || 0);

  if (msg === 'GEMINI_API_KEY_MISSING') {
    return new VocalSynthesisError(
      'GEMINI_API_KEY_MISSING',
      'خدمة الصوت الذكي (Gemini TTS) غير مهيأة بمفتاح API صالح.',
      503
    );
  }

  if (
    status === 429 ||
    /429|RESOURCE_EXHAUSTED|QUOTA|RATE.?LIMIT/i.test(msg)
  ) {
    return new VocalSynthesisError(
      'QUOTA_EXCEEDED',
      'تم استنفاد حصة توليد الصوت في Gemini TTS مؤقتاً (HTTP 429 / Quota Exceeded). لم يتم توليد معاينة صامتة أو موسيقية بديلة — يرجى الانتظار قليلاً ثم إعادة المحاولة.',
      429
    );
  }

  return new VocalSynthesisError(
    'TTS_FAILED',
    `تعذر توليد المسار الصوتي العربي من Gemini TTS: ${msg.slice(0, 180)}`,
    502
  );
}

async function callGeminiTtsSingleChunk(input: {
  text: string;
  voiceName: string;
  stylePrompt: string;
}): Promise<Buffer> {
  const ttsAi = getTtsGeminiClient();
  try {
    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: input.text,
              speechMetadata: {
                style: input.stylePrompt,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: input.voiceName },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new VocalSynthesisError(
        'EMPTY_AUDIO',
        'لم يرجع محرك Gemini TTS بيانات صوتية لهذا المقطع.',
        502
      );
    }
    const buf = Buffer.from(base64Audio, 'base64');
    if (buf.length < 44) {
      throw new VocalSynthesisError(
        'EMPTY_AUDIO',
        'البيانات الصوتية المستلمة من Gemini TTS فارغة أو غير صالحة.',
        502
      );
    }
    return buf;
  } catch (err) {
    throw classifyGeminiTtsError(err);
  }
}

export async function synthesizeArabicVocalTts(input: {
  lyrics: string;
  voiceStyle?: string;
  dialect?: string;
  mood?: string;
  regionalStyle?: string;
}): Promise<{ buffer: Buffer; lyricsPreservedChars: number; chunkCount: number }> {
  const resolved = resolveVoiceProfileStrict(
    input.voiceStyle || 'male_deep_powerful',
    'sheelati_hybrid_vocal_dsp'
  );
  if (!resolved.ok) {
    throw new VocalSynthesisError(resolved.code, resolved.error, 400);
  }

  const profile = resolved.profile;
  const hybridMap = profile.providerVoiceMapping.sheelati_hybrid_vocal_dsp;
  if (!hybridMap.geminiVoiceName) {
    throw new VocalSynthesisError(
      'VOICE_PROFILE_UNSUPPORTED',
      profile.disabledReasonAr || 'هذا الملف الصوتي غير مدعوم في وضع Gemini TTS.',
      400
    );
  }

  // Full lyrics segmentation — ZERO 380-char truncation & ALL structural labels stripped
  const vocalPlan = segmentLyricsForFullVocalSynthesis(input.lyrics, 460);
  if (vocalPlan.segments.length === 0) {
    throw new VocalSynthesisError(
      'EMPTY_AUDIO',
      'لا توجد أبيات شعرية صالحة للأداء الصوتي بعد إزالة وسوم المقاطع.',
      400
    );
  }

  const styleParts = [hybridMap.stylePromptEn];
  if (input.dialect) styleParts.push(`Dialect: ${input.dialect}`);
  if (input.mood) styleParts.push(`Emotional mood: ${input.mood}`);
  if (input.regionalStyle) styleParts.push(`Gulf poetic feel: ${input.regionalStyle}`);
  styleParts.push(
    'Perform with steady Arabic poetic cadence, warm chest resonance, and crisp pronunciation of every word without speaking section headers.'
  );
  const stylePrompt = styleParts.join('. ');

  const chunkBuffers: Buffer[] = [];
  for (const seg of vocalPlan.segments) {
    const chunkBuf = await callGeminiTtsSingleChunk({
      text: seg.text,
      voiceName: hybridMap.geminiVoiceName,
      stylePrompt,
    });
    chunkBuffers.push(chunkBuf);
  }

  const combined = concatenateWavBuffersWithPauses(chunkBuffers, 380);
  return {
    buffer: combined,
    lyricsPreservedChars: vocalPlan.totalCharsPreserved,
    chunkCount: chunkBuffers.length,
  };
}

/**
 * Generates (or returns cached) complete Arabic vocal stem using Gemini 3.8 TTS.
 * Cache key EXCLUDES regionalStyle so Variants A/B/C reuse ONE synthesized vocal stem
 * instead of consuming 3x TTS quota per Shayla!
 */
export async function getOrSynthesizeVocalStem(input: {
  lyrics: string;
  voiceProfileId?: string;
  dialect?: string;
  mood?: string;
  regionalStyle?: string;
}): Promise<SynthesizedVocalEntry> {
  const resolved = resolveVoiceProfileStrict(
    input.voiceProfileId || 'male_deep_powerful',
    'sheelati_hybrid_vocal_dsp'
  );
  if (!resolved.ok) {
    throw new VocalSynthesisError(resolved.code, resolved.error, 400);
  }

  const profileKey = resolved.profile.voiceId;
  const cleaned = cleanLyricsForSinging(input.lyrics);
  if (!cleaned) {
    throw new VocalSynthesisError(
      'EMPTY_AUDIO',
      'يرجى إدخال أبيات شعرية عربية صالحة لتوليد الصوت.',
      400
    );
  }

  // Intentionally excludes regionalStyle so Variants A, B, and C share one cached TTS call
  const hash = crypto
    .createHash('sha256')
    .update(`${profileKey}|${input.dialect || ''}|${input.mood || ''}|${cleaned}`)
    .digest('hex')
    .slice(0, 16);

  const existingId = vocalByHashCache.get(hash);
  if (existingId) {
    const cached = getCachedVocalStem(existingId);
    if (cached) return cached;
  }

  const inflight = inFlightSyntheses.get(hash);
  if (inflight) return inflight;

  const task = (async () => {
    const result = await synthesizeArabicVocalTts({
      lyrics: cleaned,
      voiceStyle: profileKey,
      dialect: input.dialect,
      mood: input.mood,
      regionalStyle: input.regionalStyle,
    });
    pruneVocalCache();
    const now = Date.now();
    const entry: SynthesizedVocalEntry = {
      vocalId: `voc_${hash}`,
      buffer: result.buffer,
      durationSec: Number(estimateWavDurationSec(result.buffer).toFixed(2)),
      voiceProfileId: profileKey,
      lyricsPreservedChars: result.lyricsPreservedChars,
      lyricsTruncated: false,
      chunkCount: result.chunkCount,
      createdAt: now,
      expiresAt: now + VOCAL_TTL_MS,
    };
    vocalByIdCache.set(entry.vocalId, entry);
    vocalByHashCache.set(hash, entry.vocalId);
    return entry;
  })();

  inFlightSyntheses.set(hash, task);
  try {
    return await task;
  } finally {
    inFlightSyntheses.delete(hash);
  }
}

export interface LyricsAssistRequest {
  mode: 'generate' | 'improve' | 'tashkeel' | 'analyze';
  lyrics?: string;
  description?: string;
  category?: string;
  dialect?: string;
  title?: string;
}

export { DEFAULT_GEMINI_TEXT_MODEL, GeminiTextApiError };

export async function runLyricsAssistant(req: LyricsAssistRequest) {
  if (!isGeminiConfigured()) {
    throw new VocalSynthesisError(
      'GEMINI_API_KEY_MISSING',
      'GEMINI_API_KEY_MISSING',
      503
    );
  }

  const systemInstruction = `أنت شاعر نبطي سعودي خبير ومدير فني متخصص في كتابة وتطوير الشيلات الخليجية والسعودية.
مهمتك مساعدة المستخدمين في كتابة وتحسين وضبط وزن وقافية وتشكيل قصائد الشيلات باللهجة السعودية الأصيلة (النجدية، الحجازية، الجنوبية، الخليجية).
قواعد صارمة:
1. في وضع التحسين (improve): حافظ على معنى وكلمات الشاعر الأصلية قدر الإمكان، واقترح نسخة محسنة للوزن والإيقاع الصوتي دون فرض التعديل.
2. قسّم القصيدة بشكل واضح إلى أقسام (مطلع، لازمة، أبيات، ترديد) لتسهيل الأداء الصوتي، ولا تُشكّل وسوم الأقسام.
3. التزم بالذوق السعودي الراقي والاحترام التام.
4. أعد الإجابة دائماً بصيغة JSON مطابقة تماماً للمخطط المطلوب.`;

  let userPrompt = '';
  if (req.mode === 'generate') {
    userPrompt = `اكتب قصيدة شيلة سعودية احترافية كاملة بعنوان "${req.title || 'شيلة جديدة'}"
التصنيف: ${req.category || 'حماسية'}
اللهجة: ${req.dialect || 'نجدية سعودية'}
الوصف المطلوب من المستخدم: ${req.description || 'شيلة فخر وكرم وترحيب بالضيوف'}
اجعلها موزونة وسلسة الغناء مع تقسيم (مطلع / أبيات / لازمة / ترديد) ووفر نسخة مشكّلة بالتشكيل الصوتي الصحيح.`;
  } else if (req.mode === 'improve') {
    userPrompt = `قم بتحسين الوزن الشعري والقافية والانسيابية الصوتية لهذه القصيدة مع الحفاظ على روح وكلمات الشاعر الأصلية:
العنوان: ${req.title || 'بدون عنوان'}
التصنيف: ${req.category || 'عام'}
الكلمات الأصلية:
${req.lyrics || ''}
اشرح التعديلات المقترحة بنقاط مختصرة وواضحة حتى يقرر المستخدم اعتمادها أو الإبقاء على نصه الأصلي.`;
  } else if (req.mode === 'tashkeel') {
    userPrompt = `أضف التشكيل العربي الدقيق (الحركات: فتحة، ضمة، كسرة، سكون، شدة) المناسب للنطق الخليجي والسعودي الصحيح عند الإنشاد الصوتي لهذه الكلمات دون تغيير أي كلمة ودون إضافة وسوم جديدة:
${req.lyrics || ''}`;
  } else {
    userPrompt = `حلّل هذه القصيدة شعرياً وموسيقياً لإنتاج شيلة احترافية:
العنوان: ${req.title || ''}
التصنيف: ${req.category || ''}
الكلمات:
${req.lyrics || ''}
قدم تحليلاً للبحر/الوزن والقافية، اقترح المقام والإيقاع الأنسب، وصغ وصفاً فنياً دقيقاً (musicPrompt) يوجّه محرك إنتاج الشيلات.`;
  }

  const { data } = await createStructuredJsonInteraction<{
    suggestedTitle: string;
    suggestedLyrics: string;
    tashkeelLyrics: string;
    meterAnalysis: string;
    improvementNotes: string[];
    recommendedMaqam: string;
    recommendedBpm: number;
    musicPrompt: string;
  }>({
    prompt: userPrompt,
    systemInstruction,
    thinkingLevel: 'low',
    timeoutMs: 25_000,
    schema: {
      type: 'object',
      properties: {
        suggestedTitle: { type: 'string', description: 'Suggested Shayla title in Arabic' },
        suggestedLyrics: { type: 'string', description: 'Generated or improved Arabic lyrics' },
        tashkeelLyrics: {
          type: 'string',
          description: 'Lyrics with Arabic diacritics (Tashkeel) for accurate vocal pronunciation',
        },
        meterAnalysis: {
          type: 'string',
          description: 'Brief Arabic analysis of poetic meter, rhyme, and vocal cadence',
        },
        improvementNotes: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of concrete suggestions or edits made',
        },
        recommendedMaqam: { type: 'string', description: 'Recommended Arabic maqam name' },
        recommendedBpm: { type: 'integer', description: 'Recommended tempo BPM between 70 and 140' },
        musicPrompt: {
          type: 'string',
          description: 'Structured music production direction prompt for AI audio models',
        },
      },
      required: [
        'suggestedTitle',
        'suggestedLyrics',
        'tashkeelLyrics',
        'meterAnalysis',
        'improvementNotes',
        'recommendedMaqam',
        'recommendedBpm',
        'musicPrompt',
      ],
    },
  });

  return data;
}

export async function generateMusicalDirection(input: {
  title: string;
  lyrics: string;
  category: string;
  regionalStyle: string;
  maqam: string;
  mood: string;
  bpm: number;
  instruments: string[];
  vocalProfile: string;
}): Promise<{
  promptSummary: string;
  variantADirection: string;
  variantBDirection: string;
  variantCDirection: string;
}> {
  const deterministicDirection = {
    promptSummary: `شيلة ${input.category} بأسلوب ${input.regionalStyle} على مقام ${input.maqam} ومزاج ${input.mood} بسرعة ${input.bpm} BPM.`,
    variantADirection: `توزيع تراثي سعودي (${input.regionalStyle}) على مقام ${input.maqam} بقيادة الإيقاع الشعبي والعود.`,
    variantBDirection: `توزيع خليجي حديث (${input.regionalStyle}) متوازن بمكساج استوديو ووتريات دافئة.`,
    variantCDirection: `توزيع حماسي (${input.regionalStyle}) بطاقة إيقاعية متصاعدة ومؤثر تضعيف ستيريو واضح.`,
  };

  if (!isGeminiConfigured()) {
    return deterministicDirection;
  }

  try {
    const { data } = await createStructuredJsonInteraction<{
      promptSummary: string;
      variantADirection: string;
      variantBDirection: string;
      variantCDirection: string;
    }>({
      prompt: `صمم توجيهاً موسيقياً احترافياً وموجزاً باللغة العربية لإنتاج ثلاث نسخ مختلفة (أ: تراثية، ب: خليجية حديثة، ج: حماسية قوية) مع الالتزام الصارم بالأسلوب الإقليمي المختار (${input.regionalStyle}) لشيلة بعنوان "${input.title}":
- التصنيف: ${input.category}
- الأسلوب الإقليمي: ${input.regionalStyle}
- المقام: ${input.maqam}
- المزاج: ${input.mood}
- السرعة: ${input.bpm} BPM
- الآلات: ${input.instruments.join(', ')}
- الأداء الصوتي: ${input.vocalProfile}
- مقتطف من الكلمات: ${input.lyrics.slice(0, 350)}`,
      thinkingLevel: 'low',
      timeoutMs: 12_000,
      schema: {
        type: 'object',
        properties: {
          promptSummary: { type: 'string' },
          variantADirection: { type: 'string' },
          variantBDirection: { type: 'string' },
          variantCDirection: { type: 'string' },
        },
        required: ['promptSummary', 'variantADirection', 'variantBDirection', 'variantCDirection'],
      },
    });
    return {
      promptSummary: data.promptSummary || deterministicDirection.promptSummary,
      variantADirection: data.variantADirection || deterministicDirection.variantADirection,
      variantBDirection: data.variantBDirection || deterministicDirection.variantBDirection,
      variantCDirection: data.variantCDirection || deterministicDirection.variantCDirection,
    };
  } catch {
    return deterministicDirection;
  }
}
