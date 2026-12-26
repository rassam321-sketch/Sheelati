import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import mammoth from 'mammoth';
import { createServer as createViteServer } from 'vite';
import crypto from 'crypto';
import {
  isAdminRole,
  optionalAuth,
  requireAdmin,
  requireAuth,
} from './server/middleware/authMiddleware';
import {
  DEFAULT_GEMINI_TEXT_MODEL,
  GeminiTextApiError,
  generateMusicalDirection,
  getCachedVocalStem,
  getOrSynthesizeVocalStem,
  isGeminiConfigured,
  runLyricsAssistant,
  VocalSynthesisError,
} from './server/services/geminiService';
import { getStudioStepAiAdvice, StudioAdvisorStep } from './server/services/studioAiAdvisor';
import { getActiveMusicProvider } from './server/providers/musicProvider';
import { audioProvider, verifyAudioToken } from './server/providers/audioProvider';
import { analyzeWavBuffer, synthesizeShaylaWav } from './server/providers/demoAudioSynth';
import {
  DEFAULT_MERCHANT_REF,
  paymentProvider,
  signDemoWebhook,
} from './server/providers/paymentProvider';
import { videoProvider } from './server/providers/videoProvider';
import {
  AudioFormat,
  PaymentGatewayId,
  PreviewVariant,
  ShaylaGenerationParams,
} from './server/providers/types';
import { AudioGenerationError, StudioEditOperation, StudioType } from './server/providers/adapters/types';
import { analyzeAndStructureArabicLyrics } from './server/services/arabicLyricsEngine';
import { analyzeArabicLyricsForLyria } from './src/lib/arabicPronunciation';
import { musicGenerationService } from './server/services/musicGenerationService';
import { resolveVoiceProfileStrict } from './server/services/voiceProfileEngine';
import {
  audioEditingService,
  audioExportService,
  costEstimationService,
  generationJobService,
  getProviderRegistryState,
  lyricsService,
  songStructureService,
  THREE_STUDIO_CATALOG,
  vocalMusicGenerationService,
  voiceProfileService,
} from './server/services/production';
import {
  analyzeProducerTurn,
  ARRANGEMENTS,
  audioAssetManager,
  buildLyria4StudioEditPrompt,
  composeIntelligentLyriaPrompt,
  composeLyricsWithProducer,
  createInitialProducerSpec,
  enhanceLyricsWithProducer,
  InstrumentalReferenceAudioInput,
  Lyria4StemAction,
  Lyria4StemTarget,
  Lyria4StudioEditOperation,
  lyriaProviderAdapter,
  mergeAndValidatePreferences,
  MUSICAL_STYLES,
  MusicalStyleId,
  musicGenerationManager,
  musicRevisionManager,
  normalizeInstrumentalAudioMime,
  PreviewSlotNumber,
  ProducerSpec,
  REVISION_ACTIONS,
  RevisionActionId,
  RHYTHM_ENERGIES,
  VOCAL_CHARACTERS,
  VOCAL_DELIVERIES,
  WORK_TYPES,
} from './server/services/producer';
import {
  AceStepGenerationInput,
  generationJobManager as unifiedMusicJobManager,
  musicEngineAudioAssetManager,
  musicGenerationService as unifiedMusicEngineService,
  PreviewSlotIndex,
} from './server/services/musicEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In-memory sliding-window rate limiter per IP
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (process.env.SHEELATI_DISABLE_RATE_LIMIT === '1') {
      return next();
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        error: 'تم تجاوز الحد المسموح للطلبات مؤقتاً. يرجى الانتظار لحظات والمحاولة مجدداً.',
        code: 'RATE_LIMITED',
      });
    }
    bucket.count += 1;
    return next();
  };
}

// Public homepage showcase Shaylat definitions (with authentic Arabic excerpts + active voice profiles)
const SHOWCASE_SAMPLES = [
  {
    id: 'showcase_najdi',
    titleAr: 'راية العز النجدية',
    titleEn: 'Banner of Najdi Pride',
    styleAr: 'تراثية نجدية · مقام البياتي',
    styleEn: 'Traditional Najdi · Bayati Maqam',
    categoryAr: 'مدح وفخر',
    categoryEn: 'Pride & Praise',
    variant: 'A' as PreviewVariant,
    maqam: 'bayati',
    bpm: 96,
    regionalStyle: 'najdi',
    vocalProfileId: 'male_deep_powerful',
    performanceType: 'solo' as const,
    excerptAr: 'يا دارنا اللي للمكارم منارة · في ظل عزك نرتقي للمعالي',
  },
  {
    id: 'showcase_modern',
    titleAr: 'ليالي الرياض الفاخرة',
    titleEn: 'Luxury Riyadh Nights',
    styleAr: 'خليجية حديثة · مقام النهاوند',
    styleEn: 'Modern Gulf · Nahawand Maqam',
    categoryAr: 'زواج وزفة',
    categoryEn: 'Wedding & Zaffa',
    variant: 'B' as PreviewVariant,
    maqam: 'nahawand',
    bpm: 104,
    regionalStyle: 'khaleeji',
    vocalProfileId: 'male_youthful',
    performanceType: 'solo' as const,
    excerptAr: 'أقبلت كالبدر في ليلة سرور · والورد يفرش خطوتك بالعطور',
  },
  {
    id: 'showcase_emotional',
    titleAr: 'شجن الصحراء والذكريات',
    titleEn: 'Desert Echoes & Memories',
    styleAr: 'شجية عاطفية · مقام الصبا',
    styleEn: 'Emotional Shaji · Saba Maqam',
    categoryAr: 'عاطفية',
    categoryEn: 'Emotional',
    variant: 'A' as PreviewVariant,
    maqam: 'saba',
    bpm: 82,
    regionalStyle: 'samri',
    vocalProfileId: 'male_warm_emotional',
    performanceType: 'solo' as const,
    excerptAr: 'سرى بي الشوق مع هبة نسيم · وذكرى غاليٍ ما غاب طيفه',
  },
  {
    id: 'showcase_energetic',
    titleAr: 'صقور المجد والعرضة',
    titleEn: 'Falcons of Glory (Ardah)',
    styleAr: 'حماسية عرضة · مقام الحجاز',
    styleEn: 'Energetic Ardah · Hijaz Maqam',
    categoryAr: 'حماسية',
    categoryEn: 'Energetic',
    variant: 'C' as PreviewVariant,
    maqam: 'hijaz',
    bpm: 122,
    regionalStyle: 'ardah',
    vocalProfileId: 'male_energetic',
    performanceType: 'stereo_doubling' as const,
    excerptAr: 'حنا هل الطولات والعزم الأكيد · يوم الملاقى ما نهاب الصعايب',
  },
];

function sendAudioWithRangeSupport(
  req: express.Request,
  res: express.Response,
  audioBuffer: Buffer,
  contentDisposition: string,
  mimeType = 'audio/wav'
) {
  const total = audioBuffer.length;
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Disposition', contentDisposition);
  res.setHeader('Cache-Control', 'no-store, private, max-age=0');
  res.setHeader('X-Robots-Tag', 'noindex');

  const rangeHeader = req.headers.range;
  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
    const start = Math.max(0, parseInt(startStr, 10) || 0);
    const end = endStr ? Math.min(total - 1, parseInt(endStr, 10)) : total - 1;
    if (start <= end && start < total) {
      const chunk = audioBuffer.subarray(start, end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', chunk.length.toString());
      return res.send(chunk);
    }
  }

  res.setHeader('Content-Length', total.toString());
  return res.send(audioBuffer);
}

export function createApiApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  // Allow up to 20mb JSON payloads specifically for /api/producer/generate (base64 MP3/WAV instrumental references for Lyria 4)
  const defaultJsonParser = express.json({ limit: '4mb' });
  const producerGenerateJsonParser = express.json({ limit: '20mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/producer/generate') {
      return producerGenerateJsonParser(req, res, next);
    }
    return defaultJsonParser(req, res, next);
  });

  // Security headers (compatible with AI Studio iframe embedding)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // 1. Public System Integration Status (honest disclosure, zero internal credentials leaked)
  app.get('/api/system/status', (_req, res) => {
    const activeCaps = musicGenerationService.getProviderCapabilities();
    const { isConfigured: _redacted, ...safeCaps } = activeCaps;
    res.json({
      gemini: {
        configured: isGeminiConfigured(),
        model: DEFAULT_GEMINI_TEXT_MODEL,
        capabilities: [
          'lyrics_generation',
          'lyrics_structuring',
          'rhyme_improvement',
          'arabic_tashkeel',
          'musical_direction',
        ],
      },
      musicProvider: {
        id: activeCaps.providerId,
        name: activeCaps.name,
        mode: activeCaps.mode === 'real_ai' ? 'live' : 'demo',
        engineMode: activeCaps.mode,
        isTrueSinging: activeCaps.supportsTrueMelodicSinging,
        externalConfigured: activeCaps.mode === 'real_ai' && activeCaps.isConfigured,
        capabilities: safeCaps,
      },
      paymentProvider: {
        mode: paymentProvider.mode,
        gateways: ['demo_moyasar', 'demo_hyperpay', 'demo_paytabs'],
        currency: 'SAR',
      },
      videoProvider: {
        id: videoProvider.id,
        name: videoProvider.name,
        status: videoProvider.status,
      },
    });
  });

  // 1b. Music Providers, Control Accuracy Matrix & Standardized Voice Profiles
  // Internal credential readiness is ONLY exposed to verified administrators.
  app.get('/api/music/providers', optionalAuth, (req, res) => {
    const isAdmin = isAdminRole(req.auth?.role);
    res.json({
      ok: true,
      ...musicGenerationService.getProvidersOverview(isAdmin),
    });
  });

  // 2. Public Homepage Showcase Audio Samples
  app.get('/api/audio/showcase', (_req, res) => {
    const enriched = SHOWCASE_SAMPLES.map((s) => {
      const preview = audioProvider.createPreview({
        projectId: s.id,
        userId: 'public_showcase',
        variant: s.variant,
        audioSeed: s.id,
        maqam: s.maqam,
        bpm: s.bpm,
        regionalStyle: s.regionalStyle,
        reverb: 45,
        echo: 28,
        stereoWidth: 75,
        noMusic: false,
        vocalProfileId: s.vocalProfileId,
        performanceType: s.performanceType,
        vocalBalance: 82,
      });
      return {
        ...s,
        durationSec: preview.durationSec,
        waveform: preview.waveform,
        previewUrl: preview.previewUrl,
        providerMode: 'demo',
      };
    });

    res.json({ samples: enriched });
  });

  // 3. Gemini AI Lyrics & Tashkeel Assistant (Authenticated)
  app.post('/api/ai/lyrics', requireAuth, rateLimit(20, 60_000), async (req, res) => {
    try {
      const { mode, lyrics, description, category, dialect, title } = req.body || {};
      if (!['generate', 'improve', 'tashkeel', 'analyze'].includes(mode)) {
        return res.status(400).json({ error: 'نوع المساعدة المطلوب غير صالح.' });
      }
      if (typeof lyrics === 'string' && lyrics.length > 12000) {
        return res.status(400).json({ error: 'النص يتجاوز الحد الأقصى المسموح به (12,000 حرف).' });
      }
      if (mode !== 'generate' && (!lyrics || typeof lyrics !== 'string' || !lyrics.trim())) {
        return res.status(400).json({ error: 'يرجى إدخال كلمات القصيدة أولاً.' });
      }

      const result = await runLyricsAssistant({
        mode,
        lyrics: typeof lyrics === 'string' ? lyrics : undefined,
        description: typeof description === 'string' ? description.slice(0, 1200) : undefined,
        category: typeof category === 'string' ? category.slice(0, 100) : undefined,
        dialect: typeof dialect === 'string' ? dialect.slice(0, 100) : undefined,
        title: typeof title === 'string' ? title.slice(0, 160) : undefined,
      });

      return res.json({ ok: true, data: result });
    } catch (err: unknown) {
      if (err instanceof GeminiTextApiError) {
        return res.status(err.httpStatus).json({
          error: err.message,
          code: err.code,
        });
      }
      if (err instanceof VocalSynthesisError && err.code === 'GEMINI_API_KEY_MISSING') {
        return res.status(503).json({
          error: 'خدمة Gemini AI غير مفعلة حالياً (مفتاح GEMINI_API_KEY غير مهيأ على الخادم).',
          code: 'GEMINI_NOT_CONFIGURED',
        });
      }
      return res.status(502).json({
        error: 'تعذر إتمام طلب المساعد الشعري من Gemini حالياً. يرجى المحاولة مجدداً.',
      });
    }
  });

  // 3b. Arabic Lyrics Processing Engine (Authenticated, preserves original poetry verbatim)
  app.post('/api/ai/lyrics-structure', requireAuth, rateLimit(25, 60_000), async (req, res) => {
    try {
      const { lyrics, dialect, category } = req.body || {};
      if (!lyrics || typeof lyrics !== 'string' || !lyrics.trim()) {
        return res.status(400).json({ error: 'يرجى إدخال كلمات القصيدة لتحليلها.' });
      }
      if (lyrics.length > 12000) {
        return res.status(400).json({ error: 'النص يتجاوز الحد الأقصى المسموح به (12,000 حرف).' });
      }

      const structured = await analyzeAndStructureArabicLyrics({
        lyrics,
        dialect: typeof dialect === 'string' ? dialect.slice(0, 80) : undefined,
        category: typeof category === 'string' ? category.slice(0, 80) : undefined,
      });

      return res.json({ ok: true, data: structured });
    } catch (err: unknown) {
      console.error('Lyrics structure error:', err);
      return res.status(500).json({ error: 'تعذر تحليل بنية القصيدة حالياً.' });
    }
  });

  // 4. Upload & Parse TXT or DOCX Lyrics File (Authenticated, strict validation, max 2MB)
  app.post('/api/lyrics/parse-upload', requireAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const { fileName, base64Content } = req.body || {};
      if (!fileName || typeof fileName !== 'string' || !base64Content || typeof base64Content !== 'string') {
        return res.status(400).json({ error: 'بيانات الملف غير مكتملة.' });
      }

      const ext = path.extname(fileName).toLowerCase();
      if (ext !== '.txt' && ext !== '.docx') {
        return res.status(400).json({ error: 'صيغة الملف غير مدعومة. يرجى رفع ملف TXT أو DOCX فقط.' });
      }

      const buffer = Buffer.from(base64Content, 'base64');
      if (buffer.length > 2 * 1024 * 1024) {
        return res.status(413).json({ error: 'حجم الملف يتجاوز الحد الأقصى المسموح (2 ميجابايت).' });
      }

      let extractedText = '';
      if (ext === '.txt') {
        extractedText = buffer.toString('utf8');
      } else {
        const result = await mammoth.extractRawText({ buffer });
        extractedText = result.value || '';
      }

      const cleanText = extractedText.replace(/\r\n/g, '\n').trim().slice(0, 12000);
      if (!cleanText) {
        return res.status(400).json({ error: 'لم يتم العثور على نص قابل للقراءة داخل الملف.' });
      }

      return res.json({
        ok: true,
        text: cleanText,
        charCount: cleanText.length,
        wordCount: cleanText.split(/\s+/).filter(Boolean).length,
      });
    } catch (err: unknown) {
      console.error('File parse error:', err);
      return res.status(400).json({ error: 'تعذر قراءة الملف المرفوع. تأكد من سلامة ملف TXT أو DOCX.' });
    }
  });

  // 5. Three-Preview Generation via MusicGenerationService (Authenticated — UID derived from Firebase ID Token ONLY)
  app.post('/api/generation/previews', requireAuth, rateLimit(12, 60_000), async (req, res) => {
    try {
      const verifiedUid = req.auth!.uid;
      const body = req.body as Partial<ShaylaGenerationParams> & {
        preferredProviderId?: string;
        useApprovedTashkeel?: boolean;
      };

      if (!body || !body.projectId || (!body.lyrics?.trim() && !body.instrumentalOnly)) {
        return res.status(400).json({ error: 'بيانات المشروع أو الكلمات غير مكتملة.' });
      }
      if (typeof body.lyrics === 'string' && body.lyrics.length > 12000) {
        return res.status(400).json({ error: 'النص يتجاوز الحد الأقصى المسموح به (12,000 حرف).' });
      }

      const safeParams: ShaylaGenerationParams & {
        preferredProviderId?: string;
        useApprovedTashkeel?: boolean;
      } = {
        ...(body as ShaylaGenerationParams),
        userId: verifiedUid, // NEVER trust req.body.userId
        lyrics: String(body.lyrics || ''),
      };

      let direction = {
        promptSummary: `شيلة ${safeParams.category} بأسلوب ${safeParams.regionalStyle} على مقام ${safeParams.maqam}`,
        variantADirection: '',
        variantBDirection: '',
        variantCDirection: '',
      };

      if (process.env.SHEELATI_AUDIO_TEST_MODE !== '1') {
        try {
          direction = await generateMusicalDirection({
            title: safeParams.title || 'شيلة بدون عنوان',
            lyrics: safeParams.lyrics,
            category: safeParams.category,
            regionalStyle: safeParams.regionalStyle,
            maqam: safeParams.maqam,
            mood: safeParams.mood,
            bpm: safeParams.bpm || 100,
            instruments: (safeParams.instruments || []).map((i) => `${i.id}(${i.intensity}%)`),
            vocalProfile: safeParams.vocalProfileId || 'male_deep_powerful',
          });
        } catch (dirErr) {
          console.warn('Direction fallback used:', dirErr instanceof Error ? dirErr.message : dirErr);
        }
      }

      const job = await musicGenerationService.generateShaylaPreviews({
        ...safeParams,
        aiDirectionPrompt: direction.promptSummary,
        variantDirections: {
          A: direction.variantADirection || undefined,
          B: direction.variantBDirection || undefined,
          C: direction.variantCDirection || undefined,
        },
      });

      return res.json({ ok: true, job });
    } catch (err: unknown) {
      if (err instanceof AudioGenerationError) {
        const status =
          err.code === 'QUOTA_EXCEEDED'
            ? 429
            : err.code === 'VOICE_PROFILE_UNSUPPORTED' || err.code === 'VOICE_PROFILE_NOT_FOUND'
            ? 400
            : 502;
        return res.status(status).json({ error: err.message, code: err.code });
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith('DAILY_QUOTA_EXCEEDED') || msg.startsWith('MAX_CONCURRENCY_REACHED')) {
        return res.status(429).json({ error: msg.split(': ').slice(1).join(': ') || msg, code: 'RATE_LIMITED' });
      }
      console.error('Preview generation error:', err);
      return res.status(500).json({
        error: 'حدث خطأ أثناء توليد المعاينات الصوتية. يمكنك إعادة المحاولة دون خصم إضافي.',
      });
    }
  });

  // 5b. Live Per-Preview Generation Status Endpoint (Firebase ID Token + Owner/Admin RBAC)
  app.get('/api/generation/jobs/:jobId', requireAuth, rateLimit(60, 60_000), (req, res) => {
    const requesterUid = req.auth!.uid;
    const isAdmin = isAdminRole(req.auth!.role);
    const statusRes = musicGenerationService.getGenerationStatus(
      req.params.jobId,
      requesterUid,
      isAdmin
    );
    if (!statusRes.ok) {
      return res.status(statusRes.status).json({ error: statusRes.error });
    }
    return res.json({ ok: true, job: statusRes.job });
  });

  // 5c. Cancel Active Generation Job (Firebase ID Token + Owner/Admin RBAC)
  app.post('/api/generation/cancel/:jobId', requireAuth, rateLimit(20, 60_000), async (req, res) => {
    const requesterUid = req.auth!.uid;
    const isAdmin = isAdminRole(req.auth!.role);
    const result = await musicGenerationService.cancelGeneration(
      req.params.jobId,
      requesterUid,
      isAdmin
    );
    if (!result.cancelled) {
      return res.status(result.error?.includes('غير مصرح') ? 403 : 404).json({ error: result.error });
    }
    return res.json({ ok: true, cancelled: true });
  });

  // 6. Regenerate Single Preview Variant (Authenticated — UID derived exclusively from verified token)
  app.post('/api/generation/regenerate', requireAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const verifiedUid = req.auth!.uid;
      const { params, variant, jobId } = req.body as {
        params: ShaylaGenerationParams & { useApprovedTashkeel?: boolean };
        variant: PreviewVariant;
        jobId?: string;
      };
      if (!params?.projectId || !['A', 'B', 'C'].includes(variant)) {
        return res.status(400).json({ error: 'طلب إعادة التوليد غير صالح.' });
      }
      const preview = await musicGenerationService.regeneratePreview({
        params: { ...params, userId: verifiedUid },
        variant,
        jobId,
      });
      return res.json({ ok: true, preview });
    } catch (err: unknown) {
      if (err instanceof AudioGenerationError) {
        const status =
          err.code === 'QUOTA_EXCEEDED'
            ? 429
            : err.code === 'VOICE_PROFILE_UNSUPPORTED' || err.code === 'VOICE_PROFILE_NOT_FOUND'
            ? 400
            : 502;
        return res.status(status).json({ error: err.message, code: err.code });
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith('FORBIDDEN_JOB_OWNER')) {
        return res.status(403).json({ error: msg.split(': ').slice(1).join(': ') || msg });
      }
      console.error('Regenerate error:', err);
      return res.status(500).json({ error: 'تعذر إعادة توليد هذه النسخة حالياً.' });
    }
  });

  // 7. Mint Fresh Temporary Preview Playback URL (Authenticated — UID derived exclusively from token)
  app.post('/api/audio/refresh-preview-url', requireAuth, rateLimit(40, 60_000), async (req, res) => {
    const verifiedUid = req.auth!.uid;
    const {
      projectId,
      variant,
      audioSeed,
      maqam,
      bpm,
      regionalStyle,
      reverb,
      echo,
      stereoWidth,
      noMusic,
      lyrics,
      vocalProfileId,
      dialect,
      mood,
      performanceType,
      vocalBalance,
      vocalId: existingVocalId,
      instrumentalOnly,
    } = req.body || {};

    if (!projectId || !['A', 'B', 'C'].includes(variant) || !audioSeed) {
      return res.status(400).json({ error: 'بيانات المعاينة غير مكتملة.' });
    }

    const requestedProfile = typeof vocalProfileId === 'string' ? vocalProfileId : 'male_deep_powerful';
    if (!instrumentalOnly) {
      const voiceCheck = resolveVoiceProfileStrict(requestedProfile, 'sheelati_hybrid_vocal_dsp');
      if (!voiceCheck.ok) {
        return res.status(400).json({ error: voiceCheck.error, code: voiceCheck.code });
      }
    }

    let resolvedVocalId: string | undefined = existingVocalId;
    let adaptedDurationSec: number | undefined;

    const cached = getCachedVocalStem(resolvedVocalId);
    if (cached) {
      adaptedDurationSec = Math.max(18, Math.min(60, Math.ceil(cached.durationSec + 2.8)));
    } else if (!instrumentalOnly && typeof lyrics === 'string' && lyrics.trim() && isGeminiConfigured()) {
      try {
        const entry = await getOrSynthesizeVocalStem({
          lyrics,
          voiceProfileId: requestedProfile,
          dialect: typeof dialect === 'string' ? dialect : undefined,
          mood: typeof mood === 'string' ? mood : undefined,
          regionalStyle: typeof regionalStyle === 'string' ? regionalStyle : undefined,
        });
        resolvedVocalId = entry.vocalId;
        adaptedDurationSec = Math.max(18, Math.min(60, Math.ceil(entry.durationSec + 2.8)));
      } catch (err: unknown) {
        if (err instanceof VocalSynthesisError) {
          return res.status(err.httpStatus).json({ error: err.message, code: err.code });
        }
        return res.status(502).json({
          error: 'فشل توليد المسار الصوتي العربي للمعاينة — لن يتم تشغيل بديل آلي صامت.',
          code: 'VOCAL_STEM_MISSING',
        });
      }
    }

    const validPerf = ['solo', 'double_tracking', 'stereo_doubling'].includes(performanceType)
      ? (performanceType as 'solo' | 'double_tracking' | 'stereo_doubling')
      : variant === 'C'
      ? 'stereo_doubling'
      : 'solo';

    const refreshed = audioProvider.createPreview({
      projectId,
      userId: verifiedUid,
      variant,
      audioSeed,
      maqam: maqam || 'bayati',
      bpm: Number(bpm) || 100,
      regionalStyle: regionalStyle || 'najdi',
      reverb: Number(reverb) || 42,
      echo: Number(echo) || 26,
      stereoWidth: Number(stereoWidth) || 75,
      noMusic: Boolean(noMusic),
      vocalId: resolvedVocalId,
      vocalProfileId: requestedProfile,
      performanceType: validPerf,
      vocalBalance: Number(vocalBalance) || 78,
      durationSec: adaptedDurationSec,
    });
    return res.json({
      ok: true,
      previewUrl: refreshed.previewUrl,
      expiresAt: refreshed.expiresAt,
      durationSec: refreshed.durationSec,
      hasArtistVocal: Boolean(resolvedVocalId),
      vocalId: resolvedVocalId,
    });
  });

  // 8. Secure Signed Temporary Preview Stream (NO trust in x-sheelati-uid / x-sheelati-admin-email / ?uid=)
  app.get('/api/audio/preview/:token', optionalAuth, async (req, res) => {
    const requesterUid = req.auth?.uid;
    const isAdmin = isAdminRole(req.auth?.role);

    const resolved = await musicGenerationService.getPreviewAudio({
      token: req.params.token,
      requesterUid,
      isAdmin,
    });

    if (!resolved.ok) {
      return res.status(resolved.status).json({ error: resolved.error });
    }

    if (resolved.fromPrivateStorage && resolved.buffer.length > 0) {
      return sendAudioWithRangeSupport(req, res, resolved.buffer, 'inline', resolved.mimeType);
    }

    const payload = resolved.payload!;
    let vocalEntry = getCachedVocalStem(payload.vocalId);

    // On-demand cached vocal synthesis for public homepage showcase samples only
    if (!vocalEntry && payload.userId === 'public_showcase' && isGeminiConfigured()) {
      const showcase = SHOWCASE_SAMPLES.find((s) => s.id === payload.projectId);
      if (showcase) {
        try {
          vocalEntry = await getOrSynthesizeVocalStem({
            lyrics: showcase.excerptAr,
            voiceProfileId: showcase.vocalProfileId,
            regionalStyle: showcase.regionalStyle,
          });
        } catch (err) {
          console.warn('Showcase vocal synthesis fallback:', err instanceof Error ? err.message : err);
        }
      }
    }

    const provider = getActiveMusicProvider();
    const audio = await provider.retrieveAudio({
      audioSeed: payload.audioSeed,
      variant: payload.variant,
      isMaster: false,
      format: 'wav_16',
      maqam: payload.maqam,
      bpm: payload.bpm,
      regionalStyle: payload.regionalStyle,
      reverb: payload.reverb,
      echo: payload.echo,
      stereoWidth: payload.stereoWidth,
      noMusic: payload.noMusic,
      vocalWavBuffer: vocalEntry?.buffer,
      performanceType: payload.performanceType,
      vocalBalance: payload.vocalBalance,
    });

    return sendAudioWithRangeSupport(req, res, audio.buffer, 'inline', 'audio/wav');
  });

  // 8b. Admin Music Engine Telemetry, Cost Controls & Provider Management (Strict Firebase Auth + Admin RBAC)
  app.get('/api/admin/music-engine', ...requireAdmin, rateLimit(30, 60_000), (_req, res) => {
    return res.json({
      ok: true,
      telemetry: musicGenerationService.getMusicEngineTelemetry(),
    });
  });

  app.post('/api/admin/music-engine/config', ...requireAdmin, rateLimit(20, 60_000), (req, res) => {
    const { activeProviderId, toggleProvider, limits } = req.body || {};
    const updated = musicGenerationService.updateAdminConfig({
      activeProviderId: typeof activeProviderId === 'string' ? activeProviderId : undefined,
      toggleProvider:
        toggleProvider && typeof toggleProvider.providerId === 'string'
          ? { providerId: toggleProvider.providerId, enabled: Boolean(toggleProvider.enabled) }
          : undefined,
      limits: limits && typeof limits === 'object' ? limits : undefined,
    });
    if (!updated.ok) {
      return res.status(400).json({ error: updated.error, telemetry: updated.telemetry });
    }
    return res.json({ ok: true, telemetry: updated.telemetry });
  });

  // 8c. Admin Audio Studio Step-by-Step AI Advisor (Strict Firebase Auth + Admin RBAC)
  app.post('/api/admin/studio/ai-assist', ...requireAdmin, rateLimit(30, 60_000), async (req, res) => {
    try {
      const stepNum = Number(req.body?.step);
      if (![1, 2, 3, 4, 5].includes(stepNum)) {
        return res.status(400).json({ error: 'رقم الخطوة غير صالح (يجب أن يكون من 1 إلى 5).' });
      }
      const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
      const advice = await getStudioStepAiAdvice(stepNum as StudioAdvisorStep, context);
      return res.json({ ok: true, advice });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Studio AI advisor error:', msg);
      return res.status(500).json({ error: 'تعذر تشغيل المساعد الذكي لهذه الخطوة حالياً.' });
    }
  });

  // 8d. Main Audio Studio AI Musical Advisor (Available to all studio creators with strict rate limit)
  app.post('/api/studio/ai-assist', rateLimit(20, 60_000), async (req, res) => {
    try {
      const stepNum = Number(req.body?.step);
      if (![1, 2, 3, 4, 5].includes(stepNum)) {
        return res.status(400).json({ error: 'رقم الخطوة غير صالح (يجب أن يكون من 1 إلى 5).' });
      }
      const rawCtx = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
      const safeContext = {
        title: typeof rawCtx.title === 'string' ? rawCtx.title.slice(0, 140) : undefined,
        lyrics: typeof rawCtx.lyrics === 'string' ? rawCtx.lyrics.slice(0, 1200) : undefined,
        maqam: typeof rawCtx.maqam === 'string' ? rawCtx.maqam.slice(0, 32) : undefined,
        regionalStyle: typeof rawCtx.regionalStyle === 'string' ? rawCtx.regionalStyle.slice(0, 40) : undefined,
        bpm: Number.isFinite(Number(rawCtx.bpm)) ? Number(rawCtx.bpm) : undefined,
        variant: ['A', 'B', 'C'].includes(rawCtx.variant) ? rawCtx.variant : undefined,
        rhythmId: typeof rawCtx.rhythmId === 'string' ? rawCtx.rhythmId.slice(0, 32) : undefined,
        leadTimbre: ['nay', 'oud_lead', 'rababa'].includes(rawCtx.leadTimbre) ? rawCtx.leadTimbre : undefined,
        noMusic: Boolean(rawCtx.noMusic),
      };
      const advice = await getStudioStepAiAdvice(stepNum as StudioAdvisorStep, safeContext);
      return res.json({ ok: true, advice });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Public Studio AI advisor error:', msg);
      return res.status(500).json({ error: 'تعذر تشغيل المساعد الذكي حالياً.' });
    }
  });

  // 9. Payment Initiation (Authenticated — UID derived exclusively from Firebase ID Token)
  app.post('/api/payments/initiate', requireAuth, rateLimit(15, 60_000), (req, res) => {
    const verifiedUid = req.auth!.uid;
    const {
      orderId,
      projectId,
      previewId,
      previewVariant,
      gateway,
      subtotalSar,
      vatRate,
      discountSar,
      audioMeta,
    } = req.body || {};

    if (!orderId || !projectId || !previewId || !['A', 'B', 'C'].includes(previewVariant)) {
      return res.status(400).json({ error: 'بيانات الطلب غير مكتملة.' });
    }

    const validGateways: PaymentGatewayId[] = ['demo_moyasar', 'demo_hyperpay', 'demo_paytabs'];
    const selectedGateway: PaymentGatewayId = validGateways.includes(gateway)
      ? gateway
      : 'demo_moyasar';

    const numSubtotal = Number(subtotalSar);
    const numVat = Number.isFinite(Number(vatRate)) ? Math.max(0, Math.min(0.3, Number(vatRate))) : 0.15;
    const numDiscount = Math.max(0, Number(discountSar) || 0);

    if (!Number.isFinite(numSubtotal) || numSubtotal < 0 || numSubtotal > 50000) {
      return res.status(400).json({ error: 'قيمة الطلب غير صالحة.' });
    }

    const session = paymentProvider.initiatePayment({
      orderId: String(orderId),
      userId: verifiedUid, // NEVER trust req.body.userId
      projectId: String(projectId),
      previewId: String(previewId),
      previewVariant,
      gateway: selectedGateway,
      subtotalSar: numSubtotal,
      vatRate: numVat,
      discountSar: Math.min(numSubtotal, numDiscount),
      audioMeta: {
        audioSeed: audioMeta?.audioSeed || `${projectId}_${previewVariant}`,
        maqam: audioMeta?.maqam || 'bayati',
        bpm: Number(audioMeta?.bpm) || 100,
        regionalStyle: audioMeta?.regionalStyle || 'najdi',
        reverb: Number(audioMeta?.reverb) || 40,
        echo: Number(audioMeta?.echo) || 25,
        stereoWidth: Number(audioMeta?.stereoWidth) || 75,
        noMusic: Boolean(audioMeta?.noMusic),
        vocalId: typeof audioMeta?.vocalId === 'string' ? audioMeta.vocalId : undefined,
        vocalProfileId: typeof audioMeta?.vocalProfileId === 'string' ? audioMeta.vocalProfileId : undefined,
        performanceType: ['solo', 'double_tracking', 'stereo_doubling'].includes(audioMeta?.performanceType)
          ? audioMeta.performanceType
          : undefined,
        vocalBalance: Number.isFinite(Number(audioMeta?.vocalBalance))
          ? Number(audioMeta?.vocalBalance)
          : undefined,
        lyrics: typeof audioMeta?.lyrics === 'string' ? audioMeta.lyrics.slice(0, 12000) : undefined,
      },
    });

    return res.json({ ok: true, session });
  });

  // 10. Server-side Payment Action in DEMO Mode (Authenticated — triggers full-payload HMAC webhook)
  app.post('/api/payments/demo-transition', requireAuth, rateLimit(20, 60_000), (req, res) => {
    const verifiedUid = req.auth!.uid;
    const { sessionId, outcome } = req.body || {};
    if (!sessionId || !['paid', 'failed', 'pending', 'refunded'].includes(outcome)) {
      return res.status(400).json({ error: 'بيانات حالة الدفع غير صالحة.' });
    }

    const existing = paymentProvider.verifyPayment(String(sessionId), verifiedUid);
    if (!existing) {
      return res.status(404).json({ error: 'جلسة الدفع غير موجودة أو غير مصرح بها.' });
    }

    const eventMap: Record<string, 'payment.paid' | 'payment.failed' | 'payment.pending' | 'payment.refunded'> = {
      paid: 'payment.paid',
      failed: 'payment.failed',
      pending: 'payment.pending',
      refunded: 'payment.refunded',
    };
    const event = eventMap[outcome];
    const webhookId = `wh_demo_${crypto.randomBytes(8).toString('hex')}`;
    const signature = signDemoWebhook({
      webhookId,
      sessionId: existing.sessionId,
      orderId: existing.orderId,
      merchantRef: existing.merchantRef || DEFAULT_MERCHANT_REF,
      amountSar: existing.totalSar,
      currency: existing.currency,
      event,
    });

    const webhookRes = paymentProvider.handleWebhook({
      webhookId,
      sessionId: existing.sessionId,
      orderId: existing.orderId,
      merchantRef: existing.merchantRef || DEFAULT_MERCHANT_REF,
      amountSar: existing.totalSar,
      currency: existing.currency,
      event,
      signature,
    });

    if (!webhookRes.ok || !webhookRes.session) {
      return res
        .status(webhookRes.statusCode || 400)
        .json({ error: webhookRes.error || 'فشل تحديث حالة الدفع.', code: webhookRes.code });
    }

    return res.json({ ok: true, session: webhookRes.session });
  });

  // 11. External Webhook Receiver (Strict HMAC-SHA256 + Anti-Replay + Amount/Currency/Order/Merchant Validation)
  app.post('/api/payments/webhook', (req, res) => {
    const signature = String(req.header('x-sheelati-signature') || '').trim();
    const { webhookId, sessionId, orderId, merchantRef, amountSar, currency, event } = req.body || {};

    const result = paymentProvider.handleWebhook({
      webhookId: String(webhookId || ''),
      sessionId: String(sessionId || ''),
      orderId: String(orderId || ''),
      merchantRef: String(merchantRef || ''),
      amountSar: Number(amountSar),
      currency: String(currency || ''),
      event,
      signature,
    });

    if (!result.ok) {
      return res
        .status(result.statusCode || 400)
        .json({ received: false, error: result.error, code: result.code });
    }

    return res.json({
      received: true,
      status: result.session?.status,
      sessionId: result.session?.sessionId,
      orderId: result.session?.orderId,
    });
  });

  // 12. Authoritative Server-Side Payment Verification & Master Download Authorization
  // PRIORITY 1C: fallbackPaidMeta REMOVED COMPLETELY! Only persistent server-verified paid transactions unlock downloads.
  app.post('/api/payments/verify', requireAuth, (req, res) => {
    const verifiedUid = req.auth!.uid;
    const { sessionId, orderId, format } = req.body || {};

    const verification = paymentProvider.verifyWithSimulatedProvider({
      sessionId: typeof sessionId === 'string' ? sessionId : undefined,
      orderId: typeof orderId === 'string' ? orderId : undefined,
      expectedOrderId: typeof orderId === 'string' ? orderId : undefined,
      userId: verifiedUid,
    });

    if (!verification.verified || !verification.session) {
      return res.status(verification.statusCode).json({
        verified: false,
        code: verification.code,
        status: verification.session?.status || 'unpaid',
        error:
          verification.error ||
          'لم يتم تأكيد الدفع لهذا الطلب على الخادم. لا يمكن فتح التحميل قبل التحقق الموثق من المعاملة.',
      });
    }

    const verifiedSession = verification.session;
    const targetFormat: AudioFormat = ['wav_16', 'wav_24'].includes(format) ? format : 'wav_16';

    const master = audioProvider.createFinalMaster({
      orderId: verifiedSession.orderId,
      projectId: verifiedSession.projectId,
      userId: verifiedUid,
      variant: verifiedSession.previewVariant,
      audioSeed: verifiedSession.audioMeta.audioSeed,
      format: targetFormat,
      maqam: verifiedSession.audioMeta.maqam,
      bpm: verifiedSession.audioMeta.bpm,
      regionalStyle: verifiedSession.audioMeta.regionalStyle,
      reverb: verifiedSession.audioMeta.reverb,
      echo: verifiedSession.audioMeta.echo,
      stereoWidth: verifiedSession.audioMeta.stereoWidth,
      noMusic: verifiedSession.audioMeta.noMusic,
      vocalId: verifiedSession.audioMeta.vocalId,
      vocalProfileId: verifiedSession.audioMeta.vocalProfileId,
      performanceType: verifiedSession.audioMeta.performanceType,
      vocalBalance: verifiedSession.audioMeta.vocalBalance,
    });

    return res.json({
      verified: true,
      status: 'paid',
      orderId: verifiedSession.orderId,
      merchantRef: verifiedSession.merchantRef,
      totalSar: verifiedSession.totalSar,
      currency: verifiedSession.currency,
      downloadUrl: master.downloadUrl,
      expiresAt: master.expiresAt,
      supportedFormats: master.supportedFormats,
    });
  });

  // 13. Verified Paid Master File Download Endpoint (Strictly checks persistent paid record + owner!)
  app.get('/api/audio/download/:token', optionalAuth, async (req, res) => {
    const payload = verifyAudioToken(req.params.token);
    if (!payload || payload.kind !== 'master' || !payload.orderId) {
      return res.status(403).json({
        error: 'رابط التحميل غير صالح أو منتهي الصلاحية.',
      });
    }

    if (req.auth && !isAdminRole(req.auth.role) && req.auth.uid !== payload.userId) {
      return res.status(403).json({
        error: 'غير مصرح بتحميل ملف مملوك لمستخدم آخر.',
      });
    }

    const verification = paymentProvider.verifyWithSimulatedProvider({
      orderId: payload.orderId,
      expectedOrderId: payload.orderId,
      userId: payload.userId,
    });

    if (!verification.verified || !verification.session) {
      return res.status(403).json({
        error: 'غير مصرح بتحميل هذا الملف قبل تأكيد حالة الدفع الموثقة على الخادم.',
        code: verification.code,
      });
    }

    const paidSession = verification.session;
    let vocalEntry = getCachedVocalStem(payload.vocalId || paidSession.audioMeta.vocalId);
    if (!vocalEntry && paidSession.audioMeta.lyrics && isGeminiConfigured()) {
      try {
        vocalEntry = await getOrSynthesizeVocalStem({
          lyrics: paidSession.audioMeta.lyrics,
          voiceProfileId:
            payload.vocalProfileId || paidSession.audioMeta.vocalProfileId || 'male_deep_powerful',
          regionalStyle: payload.regionalStyle,
        });
      } catch (err) {
        console.warn('Master vocal synthesis error:', err instanceof Error ? err.message : err);
      }
    }

    const provider = getActiveMusicProvider();
    const audio = await provider.retrieveAudio({
      audioSeed: payload.audioSeed,
      variant: payload.variant,
      isMaster: true,
      format: payload.format,
      maqam: payload.maqam,
      bpm: payload.bpm,
      regionalStyle: payload.regionalStyle,
      reverb: payload.reverb,
      echo: payload.echo,
      stereoWidth: payload.stereoWidth,
      noMusic: payload.noMusic,
      vocalWavBuffer: vocalEntry?.buffer,
      performanceType: payload.performanceType || paidSession.audioMeta.performanceType,
      vocalBalance: payload.vocalBalance || paidSession.audioMeta.vocalBalance,
    });

    if (!audio.actuallySupported) {
      return res.status(501).json({
        error: 'هذه الصيغة تتطلب تفعيل خدمة تحويل الصوت الخارجية (FFmpeg).',
      });
    }

    const safeFileName = `sheelati-${payload.orderId.replace(/[^a-zA-Z0-9_-]/g, '')}-${payload.variant}-${payload.format}.${audio.extension}`;
    res.setHeader('Content-Type', audio.mimeType);
    res.setHeader('Content-Length', audio.buffer.length.toString());
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('Cache-Control', 'no-store, private');
    return res.send(audio.buffer);
  });

  // 13b. Artist Voice Audition Endpoint (Authenticated — strictly rejects disabled group/chorus profiles!)
  app.post('/api/audio/voice-sample', requireAuth, rateLimit(20, 60_000), async (req, res) => {
    try {
      const { voiceProfileId, lyrics, dialect, regionalStyle } = req.body || {};
      const resolved = resolveVoiceProfileStrict(
        typeof voiceProfileId === 'string' ? voiceProfileId : 'male_deep_powerful',
        'sheelati_hybrid_vocal_dsp'
      );
      if (!resolved.ok) {
        return res.status(400).json({ error: resolved.error, code: resolved.code });
      }

      const profile = resolved.profile;
      const sampleText =
        typeof lyrics === 'string' && lyrics.trim().length >= 12
          ? lyrics.slice(0, 260)
          : profile.sampleLineAr;

      const entry = await getOrSynthesizeVocalStem({
        lyrics: sampleText,
        voiceProfileId: profile.voiceId,
        dialect: typeof dialect === 'string' ? dialect : undefined,
        regionalStyle: typeof regionalStyle === 'string' ? regionalStyle : undefined,
      });

      return res.json({
        ok: true,
        vocalId: entry.vocalId,
        voiceProfileId: profile.voiceId,
        voiceCategory: profile.voiceCategory,
        durationSec: entry.durationSec,
        mimeType: 'audio/wav',
        audioBase64: entry.buffer.toString('base64'),
      });
    } catch (err: unknown) {
      if (err instanceof VocalSynthesisError) {
        return res.status(err.httpStatus).json({ error: err.message, code: err.code });
      }
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Voice sample error:', msg);
      return res.status(502).json({
        error: 'تعذر تشغيل عينة الصوت حالياً. يرجى المحاولة مجدداً.',
      });
    }
  });

  // 14. Studio Vocal Synthesis (Authenticated — preserves complete lyrics, rejects disabled profiles)
  app.post('/api/audio/vocal-tts', requireAuth, rateLimit(12, 60_000), async (req, res) => {
    try {
      const { lyrics, voiceStyle, dialect, regionalStyle } = req.body || {};
      if (!lyrics || typeof lyrics !== 'string' || !lyrics.trim()) {
        return res.status(400).json({ error: 'يرجى إدخال كلمات الشيلة لتوليد الأداء الصوتي.' });
      }
      if (lyrics.length > 12000) {
        return res.status(400).json({ error: 'النص يتجاوز الحد الأقصى المسموح به (12,000 حرف).' });
      }

      const resolved = resolveVoiceProfileStrict(
        typeof voiceStyle === 'string' ? voiceStyle : 'male_deep_powerful',
        'sheelati_hybrid_vocal_dsp'
      );
      if (!resolved.ok) {
        return res.status(400).json({ error: resolved.error, code: resolved.code });
      }

      const entry = await getOrSynthesizeVocalStem({
        lyrics,
        voiceProfileId: resolved.profile.voiceId,
        dialect: typeof dialect === 'string' ? dialect : undefined,
        regionalStyle: typeof regionalStyle === 'string' ? regionalStyle : undefined,
      });

      return res.json({
        ok: true,
        vocalId: entry.vocalId,
        voiceProfileId: resolved.profile.voiceId,
        durationSec: entry.durationSec,
        lyricsPreservedChars: entry.lyricsPreservedChars,
        lyricsTruncated: false,
        mimeType: 'audio/wav',
        audioBase64: entry.buffer.toString('base64'),
      });
    } catch (err: unknown) {
      if (err instanceof VocalSynthesisError) {
        return res.status(err.httpStatus).json({ error: err.message, code: err.code });
      }
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Vocal TTS error:', msg);
      return res.status(502).json({
        error: 'تعذر توليد الأداء الصوتي بالذكاء الاصطناعي حالياً.',
      });
    }
  });

  // 15. Studio Multi-Track WAV Render & Export (Authenticated)
  app.post('/api/audio/studio-render', requireAuth, rateLimit(20, 60_000), (req, res) => {
    try {
      const body = req.body || {};
      const variant: PreviewVariant = ['A', 'B', 'C'].includes(body.variant) ? body.variant : 'A';
      const bitDepth: 16 | 24 = body.bitDepth === 24 ? 24 : 16;
      const vocalEntry = typeof body.vocalId === 'string' ? getCachedVocalStem(body.vocalId) : null;
      const vocalWavBuffer = vocalEntry ? vocalEntry.buffer : undefined;

      const allowedSpaces = ['majlis', 'hall', 'plate', 'arena', 'desert_canyon', 'cathedral'] as const;
      const reverbType = allowedSpaces.includes(body.reverbType) ? body.reverbType : 'hall';
      const allowedEchoModes = ['stereo', 'ping_pong', 'slapback', 'tape_warm'] as const;
      const echoMode = allowedEchoModes.includes(body.echoMode) ? body.echoMode : 'ping_pong';
      const allowedEchoSyncs = ['1/8', '3/16', '1/4', '3/8'] as const;
      const echoSync = allowedEchoSyncs.includes(body.echoSync) ? body.echoSync : '3/16';
      const performanceType = ['solo', 'double_tracking', 'stereo_doubling', 'group', 'chorus_response'].includes(
        body.performanceType
      )
        ? body.performanceType
        : undefined;

      const allowedTimbres = ['nay', 'oud_lead', 'rababa'] as const;
      const leadTimbre = allowedTimbres.includes(body.leadTimbre) ? body.leadTimbre : 'nay';
      const customMelodyPattern =
        Array.isArray(body.melodyPattern) && body.melodyPattern.length === 16
          ? body.melodyPattern.map((v: unknown) => {
              const n = Math.round(Number(v));
              return Number.isFinite(n) && n >= 0 ? Math.min(7, n) : -1;
            })
          : undefined;
      const vocalEntryDelaySec = Number.isFinite(Number(body.vocalEntryDelaySec))
        ? Math.max(0.1, Math.min(4.0, Number(body.vocalEntryDelaySec)))
        : undefined;

      const allowedKinds = ['intro', 'verse', 'chorus', 'outro'] as const;
      const allowedTransitions = ['none', 'gulf_roll', 'clap_pickup', 'dramatic_pause'] as const;
      const sanitizedSections =
        Array.isArray(body.sections) && body.sections.length > 0
          ? body.sections.slice(0, 12).map((s: Record<string, unknown>) => {
              const stems =
                s && typeof s.activeStems === 'object' && s.activeStems !== null
                  ? (s.activeStems as Record<string, unknown>)
                  : {};
              return {
                kind: allowedKinds.includes(s?.kind as (typeof allowedKinds)[number])
                  ? (s.kind as (typeof allowedKinds)[number])
                  : 'verse',
                bars: Math.max(1, Math.min(8, Math.round(Number(s?.bars) || 2))),
                energy: Math.max(35, Math.min(125, Math.round(Number(s?.energy) || 100))),
                activeStems: {
                  lead: stems.lead !== false,
                  oud: stems.oud !== false,
                  daf: stems.daf !== false,
                  claps: stems.claps !== false,
                  strings: stems.strings !== false,
                  bass: stems.bass !== false,
                },
                transitionOut: allowedTransitions.includes(
                  s?.transitionOut as (typeof allowedTransitions)[number]
                )
                  ? (s.transitionOut as (typeof allowedTransitions)[number])
                  : 'none',
                hemistichPause: Boolean(s?.hemistichPause),
                melodyOctaveLift: Boolean(s?.melodyOctaveLift),
              };
            })
          : undefined;

      const wav = synthesizeShaylaWav({
        audioSeed: String(body.audioSeed || 'studio_mix').slice(0, 120),
        variant,
        maqam: String(body.maqam || 'bayati').slice(0, 40),
        bpm: Math.max(65, Math.min(155, Number(body.bpm) || 100)),
        exactBpm: true,
        regionalStyle: String(body.regionalStyle || 'najdi').slice(0, 60),
        isMaster: true,
        bitDepth,
        durationSec: Math.max(8, Math.min(45, Number(body.durationSec) || 20)),
        reverb: Math.max(0, Math.min(100, Number(body.reverb ?? 46))),
        reverbType,
        reverbDecaySec: Math.max(0.6, Math.min(6.0, Number(body.reverbDecaySec ?? 3.1))),
        reverbPreDelayMs: Math.max(0, Math.min(120, Number(body.reverbPreDelayMs ?? 40))),
        reverbDampingHz: Math.max(1400, Math.min(9000, Number(body.reverbDampingHz ?? 4600))),
        reverbLowCutHz: Math.max(80, Math.min(500, Number(body.reverbLowCutHz ?? 180))),
        reverbShimmer: Math.max(0, Math.min(100, Number(body.reverbShimmer ?? 26))),
        echo: Math.max(0, Math.min(100, Number(body.echo ?? 26))),
        echoMode,
        echoSync,
        echoFeedback: Math.max(0, Math.min(72, Number(body.echoFeedback ?? 32))),
        echoToneHz: Math.max(1200, Math.min(7500, Number(body.echoToneHz ?? 3400))),
        vocalFxSend: Math.max(0, Math.min(150, Number(body.vocalFxSend ?? 125))),
        stereoWidth: Math.max(0, Math.min(100, Number(body.stereoWidth ?? 84))),
        noMusic: Boolean(body.noMusic),
        mix: body.mix && typeof body.mix === 'object' ? body.mix : undefined,
        rhythmGrid: body.rhythmGrid && typeof body.rhythmGrid === 'object' ? body.rhythmGrid : undefined,
        eqLowDb: Math.max(-12, Math.min(12, Number(body.eqLowDb) || 0)),
        eqMidDb: Math.max(-12, Math.min(12, Number(body.eqMidDb) || 0)),
        eqHighDb: Math.max(-12, Math.min(12, Number(body.eqHighDb) || 0)),
        trimStartSec: Math.max(0, Number(body.trimStartSec) || 0),
        trimEndSec: Number(body.trimEndSec) > 0 ? Number(body.trimEndSec) : undefined,
        fadeInSec: Math.max(0, Math.min(5, Number(body.fadeInSec ?? 0.4))),
        fadeOutSec: Math.max(0, Math.min(5, Number(body.fadeOutSec ?? 0.8))),
        vocalWavBuffer,
        performanceType,
        vocalBalance: Number.isFinite(Number(body.vocalBalance)) ? Number(body.vocalBalance) : 80,
        melodyPattern: customMelodyPattern,
        leadTimbre,
        vocalEntryDelaySec,
        sections: sanitizedSections,
        gulfChorusMode: ['off', 'raddat', 'majlis_choir', 'ardah_chant'].includes(body.gulfChorusMode)
          ? body.gulfChorusMode
          : 'off',
        gulfChorusLevel: Number.isFinite(Number(body.gulfChorusLevel))
          ? Math.max(0, Math.min(100, Number(body.gulfChorusLevel)))
          : 58,
        gulfChorusSpread: Number.isFinite(Number(body.gulfChorusSpread))
          ? Math.max(0, Math.min(100, Number(body.gulfChorusSpread)))
          : 80,
        gulfChorusHarmonyInterval: ['unison', 'third', 'fifth', 'octave'].includes(
          body.gulfChorusHarmonyInterval
        )
          ? body.gulfChorusHarmonyInterval
          : 'fifth',
        gulfChorusOnlyInChorus: Boolean(body.gulfChorusOnlyInChorus),
      });

      const safeTitle =
        String(body.title || 'sheelati-studio-mix')
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 40) || 'sheelati-studio-mix';

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', wav.length.toString());
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}-${bitDepth}bit.wav"`);
      res.setHeader('Cache-Control', 'no-store, private');
      return res.send(wav);
    } catch (err) {
      console.error('Studio render error:', err);
      return res.status(500).json({ error: 'تعذر تصدير الماستر الصوتي من الاستوديو.' });
    }
  });

  // 16. Server-Side Audio Quality Diagnostics (Admin-only via RBAC)
  app.get('/api/audio/diagnostics', ...requireAdmin, rateLimit(15, 60_000), (_req, res) => {
    const testCases: Array<{
      id: string;
      labelAr: string;
      variant: PreviewVariant;
      maqam: string;
      bpm: number;
      regionalStyle: string;
    }> = [
      { id: 'diag_A', labelAr: 'النسخة أ — تراثية نجدية (بياتي)', variant: 'A', maqam: 'bayati', bpm: 96, regionalStyle: 'najdi' },
      { id: 'diag_B', labelAr: 'النسخة ب — خليجية حديثة (نهاوند)', variant: 'B', maqam: 'nahawand', bpm: 104, regionalStyle: 'khaleeji' },
      { id: 'diag_C', labelAr: 'النسخة ج — عرضة حماسية (حجاز)', variant: 'C', maqam: 'hijaz', bpm: 120, regionalStyle: 'ardah' },
    ];

    const reports = testCases.map((tc) => {
      const buf = synthesizeShaylaWav({
        audioSeed: tc.id,
        variant: tc.variant,
        maqam: tc.maqam,
        bpm: tc.bpm,
        exactBpm: true,
        regionalStyle: tc.regionalStyle,
        isMaster: false,
        bitDepth: 16,
        durationSec: 12,
        reverb: 38,
        echo: 22,
        stereoWidth: 75,
      });
      return {
        ...tc,
        report: analyzeWavBuffer(buf),
      };
    });

    const allPassed = reports.every((r) => r.report.passed);
    return res.json({ ok: true, allPassed, checkedAt: new Date().toISOString(), reports });
  });

  // 17. Future Video Studio Status Endpoint (Authenticated, honest V1 coming soon)
  app.post('/api/video/render', requireAuth, async (req, res) => {
    const result = await videoProvider.renderVideo(req.body?.projectId || 'draft', '1080p');
    return res.status(501).json(result);
  });

  // 17b. Strategic 3-Studio Vocal Production API (9 Separated Services — Strict Paid-Approval Gate)
  app.get('/api/production/catalog', optionalAuth, (req, res) => {
    const isAdmin = isAdminRole(req.auth?.role);
    const studioParam = typeof req.query.studio === 'string' ? req.query.studio : undefined;
    const studioType: StudioType | undefined =
      studioParam === 'shayla' || studioParam === 'song' || studioParam === 'zaffa'
        ? studioParam
        : undefined;
    const subGenre = typeof req.query.subGenre === 'string' ? req.query.subGenre : undefined;

    const voiceResult = studioType
      ? voiceProfileService.getVoicesForStudio({ studioType, subGenre })
      : { voices: voiceProfileService.getAllProfiles(), femaleVoicesEligible: true };

    return res.json({
      ok: true,
      studios: THREE_STUDIO_CATALOG,
      voices: voiceResult.voices,
      femaleVoicesEligible: voiceResult.femaleVoicesEligible,
      registry: getProviderRegistryState({ includeInternalCredentials: isAdmin }),
    });
  });

  app.post('/api/production/lyrics/assist', requireAuth, rateLimit(20, 60_000), async (req, res) => {
    try {
      const body = req.body || {};
      const studioType: StudioType =
        body.studioType === 'song' || body.studioType === 'zaffa' ? body.studioType : 'shayla';
      const allowedActions = ['generate', 'improve', 'tashkeel', 'rhyme', 'zaffa_personalize'] as const;
      const action = allowedActions.includes(body.action) ? body.action : 'generate';

      const result = await lyricsService.assistLyrics({
        studioType,
        subGenre: typeof body.subGenre === 'string' ? body.subGenre : undefined,
        action,
        topic: String(body.topic || '').slice(0, 600),
        existingLyrics: typeof body.existingLyrics === 'string' ? body.existingLyrics.slice(0, 12000) : '',
        dialect: typeof body.dialect === 'string' ? body.dialect : undefined,
        mood: typeof body.mood === 'string' ? body.mood : undefined,
        zaffaNames: body.zaffaNames && typeof body.zaffaNames === 'object' ? body.zaffaNames : undefined,
      });
      return res.json(result);
    } catch (err: unknown) {
      if (err instanceof GeminiTextApiError) {
        return res.status(err.httpStatus).json({ error: err.message, code: err.code });
      }
      if (err instanceof VocalSynthesisError && err.code === 'GEMINI_API_KEY_MISSING') {
        return res.status(503).json({
          error: 'خدمة Gemini AI غير مفعلة حالياً (مفتاح GEMINI_API_KEY غير مهيأ على الخادم).',
          code: 'GEMINI_NOT_CONFIGURED',
        });
      }
      const msg = err instanceof Error ? err.message : 'تعذر تشغيل مساعد الكلمات حالياً.';
      return res.status(502).json({ error: msg });
    }
  });

  app.post('/api/production/structure/analyze', requireAuth, rateLimit(30, 60_000), async (req, res) => {
    try {
      const body = req.body || {};
      const lyrics = typeof body.lyrics === 'string' ? body.lyrics : '';
      if (!lyrics.trim()) {
        return res.status(400).json({ error: 'يرجى إدخال كلمات العمل لتحليل البنية والقافية والوزن.' });
      }
      const analysis = await songStructureService.analyzeStructure({
        lyrics: lyrics.slice(0, 12000),
        dialect: typeof body.dialect === 'string' ? body.dialect : undefined,
        category: typeof body.category === 'string' ? body.category : undefined,
        bpm: Number.isFinite(Number(body.bpm)) ? Number(body.bpm) : undefined,
      });
      return res.json({ ok: true, analysis });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر تحليل بنية الكلمات.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/production/cost-estimate', optionalAuth, (req, res) => {
    const body = req.body || {};
    if (typeof body.operation === 'string' && body.operation.trim()) {
      const allowedOps: StudioEditOperation[] = [
        'inpaint_section',
        'extend_song',
        'remove_vocals_instrumental',
        'isolate_stem',
        'swap_stem',
        'edit_lyrics_section',
        'change_performance_emotion',
      ];
      const op = allowedOps.includes(body.operation as StudioEditOperation)
        ? (body.operation as StudioEditOperation)
        : 'inpaint_section';
      return res.json({
        ok: true,
        editEstimate: costEstimationService.estimateEditOperation({
          providerId: typeof body.providerId === 'string' ? body.providerId : undefined,
          operation: op,
        }),
      });
    }

    const estimate = costEstimationService.estimateGeneration({
      providerId: typeof body.providerId === 'string' ? body.providerId : 'google_lyria_4',
      conceptCount: Number.isFinite(Number(body.conceptCount)) ? Number(body.conceptCount) : 3,
      durationSec: Number.isFinite(Number(body.durationSec)) ? Number(body.durationSec) : 120,
      requireTrueSinging: body.instrumentalOnly !== true,
    });
    return res.json({ ok: true, estimate });
  });

  app.post('/api/production/generate', requireAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const body = req.body || {};
      const studioType: StudioType =
        body.studioType === 'song' || body.studioType === 'zaffa' ? body.studioType : 'shayla';
      const ownerId = req.auth!.uid;

      const result = await vocalMusicGenerationService.startVocalProductionJob({
        ownerId,
        projectId: String(body.projectId || `proj_${Date.now()}`).slice(0, 80),
        studioType,
        subGenre: String(body.subGenre || '').slice(0, 80),
        title: String(body.title || 'عمل غنائي جديد').slice(0, 140),
        lyrics: String(body.lyrics || '').slice(0, 12000),
        dialect: String(body.dialect || 'najdi').slice(0, 60),
        voiceProfileId: String(body.voiceProfileId || 'male_deep_powerful').slice(0, 80),
        regionalStyle: String(body.regionalStyle || 'najdi').slice(0, 60),
        maqam: String(body.maqam || 'bayati').slice(0, 40),
        mood: String(body.mood || 'luxurious').slice(0, 40),
        bpm: Number.isFinite(Number(body.bpm)) ? Number(body.bpm) : 100,
        durationSec: Number.isFinite(Number(body.durationSec)) ? Number(body.durationSec) : 120,
        instrumentalOnly: Boolean(body.instrumentalOnly),
        preferredProviderId:
          typeof body.preferredProviderId === 'string' ? body.preferredProviderId : 'google_lyria_4',
        preferredFormat: body.preferredFormat === 'wav' ? 'wav' : 'mp3',
        useApprovedTashkeel: Boolean(body.useApprovedTashkeel),
        dryRunPlanOnly: body.dryRunPlanOnly === true,
        zaffaNames: body.zaffaNames && typeof body.zaffaNames === 'object' ? body.zaffaNames : undefined,
      });

      return res.json({ ok: true, ...result });
    } catch (err: unknown) {
      if (err instanceof AudioGenerationError) {
        return res.status(400).json({ error: err.message, code: err.code });
      }
      const msg = err instanceof Error ? err.message : 'تعذر بدء مهمة الإنتاج الغنائي.';
      return res.status(500).json({ error: msg });
    }
  });

  app.get('/api/production/jobs', requireAuth, (req, res) => {
    const isAdmin = isAdminRole(req.auth?.role);
    const jobs =
      isAdmin && req.query.all === 'true'
        ? generationJobService.listAllJobs(50)
        : generationJobService.listJobsForOwner(req.auth!.uid, 30);
    return res.json({ ok: true, jobs });
  });

  app.get('/api/production/jobs/:jobId', requireAuth, (req, res) => {
    const isAdmin = isAdminRole(req.auth?.role);
    const job = generationJobService.getJobForOwner(req.params.jobId, req.auth!.uid, isAdmin);
    if (!job) {
      return res.status(404).json({ error: 'لم يتم العثور على مهمة الإنتاج المطلوبة.' });
    }
    return res.json({ ok: true, job });
  });

  app.post('/api/production/jobs/:jobId/select', requireAuth, (req, res) => {
    const variant = req.body?.variant;
    if (!['A', 'B', 'C'].includes(variant)) {
      return res.status(400).json({ error: 'يرجى تحديد النسخة المطلوبة (A أو B أو C).' });
    }
    const existing = generationJobService.getJobForOwner(req.params.jobId, req.auth!.uid);
    if (!existing) {
      return res.status(404).json({ error: 'لم يتم العثور على المهمة.' });
    }
    const updated = generationJobService.updateJob(existing.jobId, { selectedVariant: variant });
    return res.json({ ok: true, job: updated });
  });

  app.post('/api/production/jobs/:jobId/cancel', requireAuth, (req, res) => {
    const isAdmin = isAdminRole(req.auth?.role);
    const result = generationJobService.cancelJob(req.params.jobId, req.auth!.uid, isAdmin);
    if (!result.ok) {
      return res.status(404).json({ error: result.error });
    }
    return res.json({ ok: true });
  });

  app.post('/api/production/jobs/:jobId/edit', requireAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const body = req.body || {};
      const allowedOps: StudioEditOperation[] = [
        'inpaint_section',
        'extend_song',
        'remove_vocals_instrumental',
        'isolate_stem',
        'swap_stem',
        'edit_lyrics_section',
        'change_performance_emotion',
      ];
      if (!allowedOps.includes(body.operation)) {
        return res.status(400).json({ error: 'عملية التحرير المطلوبة غير معروفة.' });
      }
      const variant: PreviewVariant = ['A', 'B', 'C'].includes(body.variant) ? body.variant : 'A';
      const result = await audioEditingService.applyStudioEdit({
        ownerId: req.auth!.uid,
        jobId: req.params.jobId,
        variant,
        operation: body.operation,
        startSec: Number.isFinite(Number(body.startSec)) ? Number(body.startSec) : undefined,
        endSec: Number.isFinite(Number(body.endSec)) ? Number(body.endSec) : undefined,
        extendDirection: body.extendDirection === 'prepend' ? 'prepend' : 'append',
        targetStem: ['vocals', 'drums', 'oud', 'strings', 'bass'].includes(body.targetStem)
          ? body.targetStem
          : undefined,
        instructionAr: String(body.instructionAr || '').slice(0, 600),
        instructionEn: typeof body.instructionEn === 'string' ? body.instructionEn.slice(0, 600) : undefined,
        updatedLyrics: typeof body.updatedLyrics === 'string' ? body.updatedLyrics.slice(0, 6000) : undefined,
        preferredFormat: body.preferredFormat === 'wav' ? 'wav' : 'mp3',
      });
      return res.json(result);
    } catch (err: unknown) {
      if (err instanceof AudioGenerationError) {
        return res.status(400).json({ error: err.message, code: err.code });
      }
      const msg = err instanceof Error ? err.message : 'تعذر تنفيذ التعديل الاستوديوي.';
      return res.status(500).json({ error: msg });
    }
  });

  app.get('/api/production/jobs/:jobId/export', requireAuth, (req, res) => {
    const v = typeof req.query.variant === 'string' && ['A', 'B', 'C'].includes(req.query.variant)
      ? (req.query.variant as PreviewVariant)
      : 'A';
    const manifest = audioExportService.getExportManifest({
      ownerId: req.auth!.uid,
      jobId: req.params.jobId,
      variant: v,
    });
    if (!manifest.ok) {
      return res.status(404).json({ error: manifest.error });
    }
    return res.json(manifest);
  });

  // 17b. Multi-Step Real Playable Clip Preview (Steps 4, 6, 9 & 12 — Zero paid API calls; renders authentic studio-tailored WAV clips)
  app.post('/api/production/preview-clip', optionalAuth, rateLimit(45, 60_000), (req, res) => {
    try {
      const body = req.body || {};
      const studioType: StudioType =
        body.studioType === 'song' || body.studioType === 'zaffa' ? body.studioType : 'shayla';
      const previewMode: 'voice_audition' | 'maqam_audition' | 'concept_audition' | 'final_clip' =
        ['voice_audition', 'maqam_audition', 'concept_audition', 'final_clip'].includes(
          body.previewMode
        )
          ? body.previewMode
          : 'final_clip';
      const variant: PreviewVariant = ['A', 'B', 'C'].includes(body.variant) ? body.variant : 'A';
      const sectionKind: 'intro' | 'verse' | 'chorus' | 'outro' = [
        'intro',
        'verse',
        'chorus',
        'outro',
      ].includes(body.sectionKind)
        ? body.sectionKind
        : 'chorus';
      const validMaqams = ['bayati', 'hijaz', 'saba', 'rast', 'nahawand', 'kurd', 'ajam'];
      const maqam = validMaqams.includes(String(body.maqam || '').toLowerCase())
        ? String(body.maqam).toLowerCase()
        : 'bayati';
      const bpm = Math.max(68, Math.min(148, Number(body.bpm) || 100));
      const defaultDur =
        previewMode === 'voice_audition' || previewMode === 'maqam_audition'
          ? 7
          : previewMode === 'concept_audition'
          ? 14
          : 18;
      const durationSec = Math.max(5, Math.min(24, Number(body.durationSec) || defaultDur));
      const vocalBalance = Math.max(40, Math.min(100, Number(body.vocalBalance ?? 82)));
      const masteringWarmth = Math.max(20, Math.min(100, Number(body.masteringWarmth ?? 65)));
      const subGenre = String(body.subGenre || '').slice(0, 60);
      const rawRegionalStyle = String(body.regionalStyle || 'najdi').slice(0, 60);
      const mood = String(body.mood || 'luxurious').slice(0, 40);
      const voiceProfileId = String(body.voiceProfileId || '').slice(0, 80);
      const voiceGender = ['male', 'female', 'ensemble'].includes(body.voiceGender)
        ? (body.voiceGender as 'male' | 'female' | 'ensemble')
        : 'male';
      const voiceAgeGroup = ['youthful', 'mature', 'all_ages'].includes(body.voiceAgeGroup)
        ? (body.voiceAgeGroup as 'youthful' | 'mature' | 'all_ages')
        : 'mature';

      // Tailor musical arrangement, timbre, reverb hall, and mix authentically per Studio Type & Preview Mode
      const effectiveRegionalStyle =
        studioType === 'zaffa'
          ? 'zaffa_gulf'
          : studioType === 'song' && rawRegionalStyle === 'traditional_saudi'
          ? 'khaleeji'
          : rawRegionalStyle;

      // Distinct lead timbre per mode, voice profile, or A/B/C concept
      let leadTimbre: 'nay' | 'oud_lead' | 'rababa' =
        studioType === 'zaffa'
          ? variant === 'B'
            ? 'oud_lead'
            : 'nay'
          : studioType === 'song'
          ? variant === 'C'
            ? 'nay'
            : 'oud_lead'
          : variant === 'A'
          ? 'rababa'
          : variant === 'B'
          ? 'oud_lead'
          : 'nay';

      if (previewMode === 'voice_audition') {
        if (voiceGender === 'female') {
          leadTimbre = 'nay';
        } else if (voiceGender === 'ensemble') {
          leadTimbre = 'rababa';
        } else if (
          voiceProfileId.includes('tarab') ||
          voiceProfileId.includes('romantic') ||
          voiceProfileId.includes('hijazi')
        ) {
          leadTimbre = 'oud_lead';
        } else if (voiceProfileId.includes('deep') || voiceProfileId.includes('najdi')) {
          leadTimbre = 'rababa';
        } else {
          leadTimbre = 'nay';
        }
      } else if (previewMode === 'maqam_audition') {
        leadTimbre = maqam === 'saba' || maqam === 'hijaz' ? 'nay' : maqam === 'rast' || maqam === 'ajam' ? 'oud_lead' : 'rababa';
      }

      const reverbType: 'majlis' | 'hall' | 'plate' | 'arena' | 'desert_canyon' | 'cathedral' =
        previewMode === 'voice_audition'
          ? voiceGender === 'female'
            ? 'hall'
            : voiceGender === 'ensemble'
            ? 'arena'
            : 'majlis'
          : previewMode === 'concept_audition'
          ? variant === 'A'
            ? studioType === 'zaffa'
              ? 'hall'
              : 'majlis'
            : variant === 'B'
            ? 'plate'
            : 'arena'
          : studioType === 'zaffa'
          ? 'hall'
          : studioType === 'song'
          ? 'plate'
          : variant === 'C'
          ? 'arena'
          : 'majlis';

      const warmthNorm = (masteringWarmth - 50) / 50; // -0.6 .. +1.0
      const leadLevel = Math.round(62 + (vocalBalance - 40) * 0.55);

      let mix =
        studioType === 'zaffa'
          ? {
              lead: leadLevel,
              oud: 74,
              daf: sectionKind === 'intro' ? 54 : 88,
              claps: sectionKind === 'chorus' ? 86 : sectionKind === 'intro' ? 32 : 66,
              strings: 90,
              bass: 78,
            }
          : studioType === 'song'
          ? {
              lead: leadLevel,
              oud: 80,
              daf: sectionKind === 'intro' ? 42 : 70,
              claps: sectionKind === 'chorus' ? 54 : 26,
              strings: 88,
              bass: 84,
            }
          : {
              lead: leadLevel,
              oud: 78,
              daf: sectionKind === 'intro' ? 58 : 88,
              claps: sectionKind === 'chorus' ? 90 : sectionKind === 'intro' ? 35 : 74,
              strings: 64,
              bass: 72,
            };

      if (previewMode === 'voice_audition') {
        mix = {
          lead: 96,
          oud: voiceGender === 'female' ? 76 : 68,
          daf: voiceGender === 'ensemble' ? 84 : 58,
          claps: voiceGender === 'ensemble' ? 86 : 38,
          strings: voiceGender === 'female' ? 86 : 62,
          bass: voiceAgeGroup === 'mature' ? 82 : 66,
        };
      } else if (previewMode === 'maqam_audition') {
        mix = {
          lead: 94,
          oud: 86,
          daf: 76,
          claps: studioType === 'song' ? 34 : 68,
          strings: 72,
          bass: 70,
        };
      } else if (previewMode === 'concept_audition') {
        // Make Concepts A / B / C distinctly contrasted in arrangement density & percussive drive
        if (variant === 'A') {
          mix = { ...mix, lead: Math.min(98, mix.lead + 6), oud: 86, daf: 84, claps: studioType === 'song' ? 44 : 84, strings: 72 };
        } else if (variant === 'B') {
          mix = { ...mix, lead: Math.min(98, mix.lead + 4), oud: 90, daf: 62, claps: 32, strings: 94, bass: 86 };
        } else {
          mix = { ...mix, lead: Math.min(98, mix.lead + 8), oud: 76, daf: 94, claps: 92, strings: 84, bass: 88 };
        }
      }

      // Build distinct section dynamics
      const sectionBlocks =
        previewMode === 'voice_audition'
          ? [
              {
                kind: 'verse' as const,
                bars: 2,
                energy: voiceGender === 'ensemble' ? 108 : 92,
                activeStems: {
                  lead: true,
                  oud: true,
                  daf: true,
                  claps: voiceGender === 'ensemble',
                  strings: true,
                  bass: true,
                },
                transitionOut: 'none' as const,
                hemistichPause: false,
                melodyOctaveLift: voiceGender === 'female',
              },
            ]
          : previewMode === 'maqam_audition'
          ? [
              {
                kind: 'chorus' as const,
                bars: 2,
                energy: 98,
                activeStems: { lead: true, oud: true, daf: true, claps: studioType !== 'song', strings: true, bass: true },
                transitionOut: 'none' as const,
                hemistichPause: false,
              },
            ]
          : previewMode === 'concept_audition'
          ? variant === 'A'
            ? [
                {
                  kind: 'verse' as const,
                  bars: 2,
                  energy: 90,
                  activeStems: { lead: true, oud: true, daf: true, claps: studioType !== 'song', strings: true, bass: true },
                  transitionOut: 'clap_pickup' as const,
                  hemistichPause: true,
                },
                {
                  kind: 'chorus' as const,
                  bars: 2,
                  energy: 110,
                  activeStems: { lead: true, oud: true, daf: true, claps: true, strings: true, bass: true },
                  transitionOut: 'none' as const,
                  hemistichPause: false,
                },
              ]
            : variant === 'B'
            ? [
                {
                  kind: 'intro' as const,
                  bars: 2,
                  energy: 74,
                  activeStems: { lead: true, oud: true, daf: false, claps: false, strings: true, bass: true },
                  transitionOut: 'gulf_roll' as const,
                  hemistichPause: true,
                },
                {
                  kind: 'verse' as const,
                  bars: 2,
                  energy: 94,
                  activeStems: { lead: true, oud: true, daf: true, claps: false, strings: true, bass: true },
                  transitionOut: 'none' as const,
                  hemistichPause: false,
                  melodyOctaveLift: true,
                },
              ]
            : [
                {
                  kind: 'chorus' as const,
                  bars: 4,
                  energy: 118,
                  activeStems: { lead: true, oud: true, daf: true, claps: true, strings: true, bass: true },
                  transitionOut: 'gulf_roll' as const,
                  hemistichPause: false,
                  melodyOctaveLift: true,
                },
              ]
          : sectionKind === 'intro'
          ? [
              {
                kind: 'intro' as const,
                bars: 3,
                energy: 68,
                activeStems: { lead: true, oud: true, daf: false, claps: false, strings: true, bass: true },
                transitionOut: 'gulf_roll' as const,
                hemistichPause: true,
              },
              {
                kind: 'verse' as const,
                bars: 3,
                energy: 86,
                activeStems: { lead: true, oud: true, daf: true, claps: false, strings: true, bass: true },
                transitionOut: 'none' as const,
                hemistichPause: false,
              },
            ]
          : sectionKind === 'verse'
          ? [
              {
                kind: 'verse' as const,
                bars: 4,
                energy: 92,
                activeStems: { lead: true, oud: true, daf: true, claps: studioType !== 'song', strings: true, bass: true },
                transitionOut: 'clap_pickup' as const,
                hemistichPause: true,
              },
              {
                kind: 'chorus' as const,
                bars: 2,
                energy: 108,
                activeStems: { lead: true, oud: true, daf: true, claps: true, strings: true, bass: true },
                transitionOut: 'none' as const,
                hemistichPause: false,
              },
            ]
          : sectionKind === 'outro'
          ? [
              {
                kind: 'chorus' as const,
                bars: 2,
                energy: 96,
                activeStems: { lead: true, oud: true, daf: true, claps: true, strings: true, bass: true },
                transitionOut: 'dramatic_pause' as const,
                hemistichPause: false,
              },
              {
                kind: 'outro' as const,
                bars: 4,
                energy: 64,
                activeStems: { lead: true, oud: true, daf: false, claps: false, strings: true, bass: true },
                transitionOut: 'none' as const,
                hemistichPause: true,
              },
            ]
          : [
              {
                kind: 'chorus' as const,
                bars: 6,
                energy: 116,
                activeStems: { lead: true, oud: true, daf: true, claps: true, strings: true, bass: true },
                transitionOut: 'gulf_roll' as const,
                hemistichPause: false,
                melodyOctaveLift: true,
              },
            ];

      const gulfChorusMode: 'off' | 'raddat' | 'majlis_choir' | 'ardah_chant' =
        previewMode === 'voice_audition'
          ? voiceGender === 'ensemble'
            ? 'ardah_chant'
            : voiceGender === 'female'
            ? 'majlis_choir'
            : 'off'
          : studioType === 'song'
          ? variant === 'C'
            ? 'majlis_choir'
            : 'off'
          : studioType === 'zaffa'
          ? 'majlis_choir'
          : variant === 'C' || mood === 'energetic'
          ? 'ardah_chant'
          : variant === 'B'
          ? 'majlis_choir'
          : 'raddat';

      // Explicit Maqam showcase melody for Step 6 so every Arabic scale's intervals are unmistakably heard
      const maqamShowcaseMelody: number[] | undefined =
        previewMode === 'maqam_audition'
          ? [0, 1, 2, 3, 4, 3, 2, 1, 2, 4, 5, 4, 3, 2, 1, 0]
          : undefined;

      // EQ register shaping for Step 4 voice audition (deep baritone vs bright soprano vs youthful tenor)
      const voiceLowShift =
        previewMode === 'voice_audition'
          ? voiceGender === 'female'
            ? -2.2
            : voiceAgeGroup === 'mature'
            ? 3.0
            : 0.6
          : 0;
      const voiceHighShift =
        previewMode === 'voice_audition'
          ? voiceGender === 'female'
            ? 3.2
            : voiceAgeGroup === 'youthful'
            ? 1.8
            : -0.4
          : 0;

      const audioSeed = [
        previewMode,
        studioType,
        subGenre || 'default',
        voiceProfileId || 'voice_default',
        String(body.title || 'work').slice(0, 40),
        maqam,
        effectiveRegionalStyle,
        variant,
        sectionKind,
      ].join('|');

      const wav = synthesizeShaylaWav({
        audioSeed,
        variant,
        maqam,
        bpm,
        exactBpm: true,
        regionalStyle: effectiveRegionalStyle,
        isMaster: false,
        bitDepth: 16,
        durationSec,
        reverb: Math.round(38 + masteringWarmth * 0.28),
        reverbType,
        reverbDecaySec: studioType === 'zaffa' || voiceGender === 'female' ? 3.4 : 2.6,
        reverbShimmer:
          studioType === 'zaffa' || voiceGender === 'female'
            ? 44
            : Math.round(18 + masteringWarmth * 0.2),
        echo: studioType === 'song' ? 28 : 22,
        echoMode: studioType === 'song' || variant === 'B' ? 'tape_warm' : 'stereo',
        echoSync: '1/4',
        stereoWidth: studioType === 'song' || variant === 'C' ? 88 : 80,
        mix,
        eqLowDb: Number((warmthNorm * 2.4 + voiceLowShift).toFixed(1)),
        eqMidDb: Number((studioType === 'shayla' ? 0.6 : -0.4).toFixed(1)),
        eqHighDb: Number((1.0 + warmthNorm * 1.1 + voiceHighShift).toFixed(1)),
        fadeInSec: sectionKind === 'intro' ? 0.85 : 0.2,
        fadeOutSec: sectionKind === 'outro' ? 1.8 : 0.55,
        leadTimbre,
        melodyPattern: maqamShowcaseMelody,
        sections: sectionBlocks,
        gulfChorusMode,
        gulfChorusLevel:
          previewMode === 'voice_audition' && voiceGender === 'ensemble'
            ? 78
            : sectionKind === 'chorus' || previewMode === 'concept_audition'
            ? 68
            : 42,
        gulfChorusSpread: 82,
        gulfChorusHarmonyInterval:
          studioType === 'zaffa' || voiceGender === 'female' ? 'octave' : 'fifth',
        gulfChorusOnlyInChorus:
          previewMode !== 'voice_audition' &&
          previewMode !== 'concept_audition' &&
          sectionKind !== 'chorus',
      });

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', wav.length.toString());
      res.setHeader('X-Sheelati-Preview-Classification', 'instrumental_only');
      res.setHeader('X-Sheelati-Preview-Mode', previewMode);
      res.setHeader('X-Sheelati-Preview-Source', 'gulf_maqam_dsp_preview');
      res.setHeader('Cache-Control', 'no-store, private');
      return res.send(wav);
    } catch (err) {
      console.error('Production preview-clip error:', err);
      return res.status(500).json({ error: 'تعذر توليد معاينة المقطع الصوتي حالياً.' });
    }
  });

  // =========================================================================
  // 17b. INTELLIGENT MUSIC PRODUCTION STUDIO (Google Lyria Methodology)
  // =========================================================================

  // Verified Google Lyria capabilities, paid gate status, engine settings, and Gulf catalog options
  app.get('/api/producer/capabilities', (_req, res) => {
    const capabilities = lyriaProviderAdapter.getProviderCapabilities('lyria-4');
    return res.json({
      ok: true,
      capabilities: {
        providerId: capabilities.providerId,
        activeModel: capabilities.activeModel,
        fallbackModel: capabilities.fallbackModel,
        paidGateEnabled: capabilities.paidGateEnabled,
        liveExecutionReady: capabilities.liveExecutionReady,
        mockTestModeAllowed: capabilities.mockTestModeAllowed,
        mockModeEnabled: capabilities.mockModeEnabled,
        engineSettings: capabilities.engineSettings,
        oneTimeTest: capabilities.oneTimeTest,
        retryPolicy: capabilities.retryPolicy,
        activationNoticeAr: capabilities.activationNoticeAr,
        models: capabilities.models,
        checkedAt: capabilities.checkedAt,
      },
      catalog: {
        workTypes: WORK_TYPES,
        musicalStyles: MUSICAL_STYLES,
        rhythmEnergies: RHYTHM_ENERGIES,
        vocalCharacters: VOCAL_CHARACTERS,
        vocalDeliveries: VOCAL_DELIVERIES,
        arrangements: ARRANGEMENTS,
        revisionActions: REVISION_ACTIONS,
      },
    });
  });

  // Zero-Spend ($0) Read-Only Lyria Production Preflight Check (Never executes generation or billing)
  app.get('/api/producer/preflight', optionalAuth, rateLimit(20, 60_000), async (_req, res) => {
    try {
      const report = await lyriaProviderAdapter.runZeroSpendPreflight();
      return res.json({ ok: true, preflight: report });
    } catch (err) {
      console.error('Producer preflight error:', err);
      return res.status(500).json({ error: 'تعذر تنفيذ فحص جاهزية Google Lyria حالياً.' });
    }
  });

  // One-Time Test Mode Control (Allows strictly 1 paid call ONLY after explicit approval & LYRIA_4_PAID_ENABLED=true)
  app.post('/api/producer/one-time-test', requireAuth, rateLimit(15, 60_000), (req, res) => {
    const body = req.body || {};
    const actor = req.auth!.email || req.auth!.uid;
    const action = body.action === 'arm' ? 'arm' : body.action === 'disarm' ? 'disarm' : 'status';

    if (action === 'status') {
      return res.json({
        ok: true,
        oneTimeTest: lyriaProviderAdapter.getOneTimeTestState(),
        retryPolicy: lyriaProviderAdapter.getProviderCapabilities('lyria-4').retryPolicy,
      });
    }

    if (action === 'disarm') {
      const result = lyriaProviderAdapter.disarmOneTimeTest(actor);
      return res.json({
        ok: true,
        oneTimeTest: result.state,
        capabilities: lyriaProviderAdapter.getProviderCapabilities('lyria-4'),
      });
    }

    const targetModel = ['lyria-4', 'lyria-3.5', 'lyria-3-clip-preview'].includes(body.targetModel)
      ? body.targetModel
      : 'lyria-4';

    const armed = lyriaProviderAdapter.armOneTimeTest({
      approvedBy: actor,
      confirmSinglePaidCall: body.confirmSinglePaidCall === true,
      targetModel,
      reasonAr: typeof body.reasonAr === 'string' ? body.reasonAr.slice(0, 240) : undefined,
    });

    if (!armed.ok) {
      return res.status(403).json({
        ok: false,
        code: armed.code,
        error: armed.error,
        oneTimeTest: lyriaProviderAdapter.getOneTimeTestState(),
      });
    }

    return res.json({
      ok: true,
      oneTimeTest: armed.state,
      capabilities: lyriaProviderAdapter.getProviderCapabilities('lyria-4'),
    });
  });

  // Production Engine Settings for Intelligent Producer (Toggle Free Mock Mode ONLY; Paid Lyria 4 Remains Locked)
  app.get('/api/producer/engine-settings', optionalAuth, (_req, res) => {
    const settings = lyriaProviderAdapter.getEngineSettings();
    return res.json({
      ok: true,
      settings,
      oneTimeTest: lyriaProviderAdapter.getOneTimeTestState(),
      retryPolicy: lyriaProviderAdapter.getProviderCapabilities('lyria-4').retryPolicy,
      mockTestModeAllowed: lyriaProviderAdapter.isMockTestModeAllowed(),
    });
  });

  app.post('/api/producer/engine-settings', requireAuth, rateLimit(20, 60_000), (req, res) => {
    const body = req.body || {};
    if (body.paidLyria4Enabled === true || body.enablePaidLyria4 === true) {
      return res.status(403).json({
        error:
          'تفعيل Google Lyria 4 المدفوع مقفل برمجياً ولا يمكن تشغيله إلا بعد موافقتك الصريحة وتفعيل المتغير LYRIA_4_PAID_ENABLED=true.',
        code: 'LYRIA_PAID_ACTIVATION_LOCKED',
      });
    }
    if (typeof body.mockModeEnabled !== 'boolean') {
      return res.status(400).json({ error: 'يرجى تحديد قيمة منطقية صالحة لخيار mockModeEnabled.' });
    }
    const updated = lyriaProviderAdapter.updateEngineSettings({
      mockModeEnabled: body.mockModeEnabled,
      updatedBy: req.auth!.email || req.auth!.uid,
    });
    if (!updated.ok) {
      return res.status(400).json({ error: updated.error });
    }
    return res.json({
      ok: true,
      settings: updated.settings,
      oneTimeTest: lyriaProviderAdapter.getOneTimeTestState(),
      capabilities: lyriaProviderAdapter.getProviderCapabilities('lyria-4'),
    });
  });

  // Adaptive Arabic RTL Producer Conversation (1 question at a time + multi-field inference)
  app.post('/api/producer/chat', optionalAuth, rateLimit(30, 60_000), async (req, res) => {
    try {
      const { userMessage, currentSpec, history, directFieldUpdate } = req.body || {};
      const cleanMessage = typeof userMessage === 'string' ? userMessage.trim().slice(0, 12000) : '';
      if (!cleanMessage && !directFieldUpdate) {
        return res.status(400).json({ error: 'يرجى كتابة رسالتك أو اختيار أحد الخيارات.' });
      }

      const safeSpec: ProducerSpec =
        currentSpec && typeof currentSpec === 'object'
          ? { ...createInitialProducerSpec(), ...(currentSpec as Partial<ProducerSpec>) }
          : createInitialProducerSpec();

      const safeHistory = Array.isArray(history) ? history.slice(-10) : [];

      const turn = await analyzeProducerTurn({
        userMessage: cleanMessage,
        currentSpec: safeSpec,
        history: safeHistory,
        directFieldUpdate:
          directFieldUpdate && typeof directFieldUpdate === 'object'
            ? (directFieldUpdate as Partial<ProducerSpec>)
            : undefined,
      });

      return res.json({ ok: true, turn });
    } catch (err) {
      console.error('Producer chat error:', err);
      return res.status(500).json({ error: 'تعذر تحليل رسالتك حالياً. يرجى المحاولة مجدداً.' });
    }
  });

  // AI Lyrics Composition for Producer (returns draft requiring user approval)
  app.post('/api/producer/lyrics/compose', optionalAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const { currentSpec, brief } = req.body || {};
      const safeSpec: ProducerSpec =
        currentSpec && typeof currentSpec === 'object'
          ? { ...createInitialProducerSpec(), ...(currentSpec as Partial<ProducerSpec>) }
          : createInitialProducerSpec();

      const safeBrief = {
        topic: typeof brief?.topic === 'string' ? brief.topic.trim().slice(0, 400) : '',
        occasion: typeof brief?.occasion === 'string' ? brief.occasion.trim().slice(0, 200) : '',
        dialect: typeof brief?.dialect === 'string' ? brief.dialect.trim().slice(0, 80) : safeSpec.dialect,
        rhyme: typeof brief?.rhyme === 'string' ? brief.rhyme.trim().slice(0, 80) : '',
        emotion: typeof brief?.emotion === 'string' ? brief.emotion.trim().slice(0, 120) : '',
        customNames: typeof brief?.customNames === 'string' ? brief.customNames.trim().slice(0, 160) : '',
      };

      const composed = await composeLyricsWithProducer({
        spec: safeSpec,
        brief: safeBrief,
      });

      return res.json({ ok: true, ...composed });
    } catch (err) {
      console.error('Producer lyrics compose error:', err);
      return res.status(500).json({ error: 'تعذر تأليف الكلمات حالياً.' });
    }
  });

  // AI Lyrics Enhancement for Producer (returns draft preserving user intent)
  app.post('/api/producer/lyrics/enhance', optionalAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const { currentSpec, rawLyrics, instructions } = req.body || {};
      if (typeof rawLyrics !== 'string' || !rawLyrics.trim()) {
        return res.status(400).json({ error: 'يرجى إدخال الكلمات المطلوب تحسينها أولاً.' });
      }
      if (rawLyrics.length > 12000) {
        return res.status(400).json({ error: 'النص يتجاوز الحد الأقصى المسموح (12,000 حرف).' });
      }

      const safeSpec: ProducerSpec =
        currentSpec && typeof currentSpec === 'object'
          ? { ...createInitialProducerSpec(), ...(currentSpec as Partial<ProducerSpec>) }
          : createInitialProducerSpec();

      const enhanced = await enhanceLyricsWithProducer({
        spec: safeSpec,
        rawLyrics,
        instructions: typeof instructions === 'string' ? instructions.slice(0, 400) : undefined,
      });

      return res.json({ ok: true, ...enhanced });
    } catch (err) {
      console.error('Producer lyrics enhance error:', err);
      return res.status(500).json({ error: 'تعذر تحسين الكلمات حالياً.' });
    }
  });

  // Upload & Parse TXT or DOCX Lyrics inside Intelligent Producer (Authenticated, max 2MB)
  app.post('/api/producer/lyrics/upload', requireAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const { fileName, base64Content } = req.body || {};
      if (!fileName || typeof fileName !== 'string' || !base64Content || typeof base64Content !== 'string') {
        return res.status(400).json({ error: 'بيانات الملف غير مكتملة.' });
      }
      const ext = path.extname(fileName).toLowerCase();
      if (ext !== '.txt' && ext !== '.docx') {
        return res.status(400).json({ error: 'صيغة الملف غير مدعومة. يرجى رفع ملف TXT أو DOCX فقط.' });
      }
      const buffer = Buffer.from(base64Content, 'base64');
      if (buffer.length > 2 * 1024 * 1024) {
        return res.status(413).json({ error: 'حجم الملف يتجاوز 2 ميجابايت.' });
      }
      const extractedText =
        ext === '.txt'
          ? buffer.toString('utf8')
          : (await mammoth.extractRawText({ buffer })).value || '';
      const cleanText = extractedText.replace(/\r\n/g, '\n').trim().slice(0, 12000);
      if (!cleanText) {
        return res.status(400).json({ error: 'الملف فارغ أو لا يحتوي على نص قابل للقراءة.' });
      }
      return res.json({
        ok: true,
        text: cleanText,
        charCount: cleanText.length,
        wordCount: cleanText.split(/\s+/).filter(Boolean).length,
      });
    } catch (err) {
      console.error('Producer lyrics upload error:', err);
      return res.status(400).json({ error: 'تعذر قراءة الملف المرفوع.' });
    }
  });

  // Deterministic Zero-Cost ($0) Arabic Tashkeel & Pronunciation Readiness Check (Never triggers paid calls)
  app.post('/api/producer/lyrics/tashkeel-check', optionalAuth, rateLimit(40, 60_000), (req, res) => {
    const { lyrics, title } = req.body || {};
    if (typeof lyrics !== 'string' || !lyrics.trim()) {
      return res.status(400).json({ error: 'يرجى إدخال كلمات العمل لفحص التشكيل ومخارج النطق.' });
    }
    if (lyrics.length > 12000) {
      return res.status(400).json({ error: 'النص يتجاوز الحد الأقصى المسموح (12,000 حرف).' });
    }
    const analysis = analyzeArabicLyricsForLyria(
      lyrics.slice(0, 12000),
      typeof title === 'string' ? title.slice(0, 180) : undefined
    );
    return res.json({
      ok: true,
      zeroSpendConfirmed: true,
      analysis,
    });
  });

  // Compose 13-Part English Lyria Prompt from Approved Preferences (Zero Paid Calls)
  app.post('/api/producer/prompt/compose', optionalAuth, rateLimit(20, 60_000), async (req, res) => {
    try {
      const { spec, versionNumber, targetModel, reasonAr, mockTestMode } = req.body || {};
      if (!spec || typeof spec !== 'object') {
        return res.status(400).json({ error: 'بيانات المواصفات غير مكتملة.' });
      }
      const { spec: validated } = mergeAndValidatePreferences(
        createInitialProducerSpec(),
        spec as Partial<ProducerSpec>
      );
      if (!validated.approvedLyrics?.trim() && !validated.rawLyrics?.trim()) {
        return res.status(400).json({ error: 'يجب اعتماد كلمات العمل أولاً قبل بناء برومبت الإنتاج.' });
      }

      const safeModel = ['lyria-4', 'lyria-3.5', 'lyria-3-clip-preview'].includes(targetModel)
        ? targetModel
        : 'lyria-4';
      const oneTimeEnforced = lyriaProviderAdapter.getOneTimeTestState().enforced;

      const composedPrompt = await composeIntelligentLyriaPrompt({
        spec: validated,
        versionNumber: Number(versionNumber) || 1,
        targetModel: safeModel,
        reasonAr: typeof reasonAr === 'string' ? reasonAr.slice(0, 240) : undefined,
        enrichWithGemini: Boolean(
          !mockTestMode && !oneTimeEnforced && lyriaProviderAdapter.isLiveReady()
        ),
      });

      return res.json({ ok: true, composedPrompt, validatedSpec: validated });
    } catch (err) {
      console.error('Producer prompt compose error:', err);
      return res.status(500).json({ error: 'تعذر بناء برومبت الإنتاج حالياً.' });
    }
  });

  // Start Approved Production via Google Lyria (Strictly Requires Auth + Explicit User Approval; $0 Safe Gate / Dev Mock Harness)
  app.post('/api/producer/generate', requireAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const verifiedUid = req.auth!.uid;
      const {
        musicRequestId,
        spec,
        userApproved,
        versionNumber,
        targetModel,
        existingPrompt,
        previewSlot,
        idempotencyKey,
        allowFallbackToLyria35,
        mockTestMode,
        mockSimulateFailure,
        instrumentalReferenceAudio,
      } = req.body || {};

      if (userApproved !== true) {
        return res.status(400).json({
          error: 'يجب تأكيد اعتماد المواصفات صراحةً قبل بدء الإنتاج.',
          code: 'USER_APPROVAL_REQUIRED',
        });
      }

      const cleanReqId =
        typeof musicRequestId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(musicRequestId)
          ? musicRequestId
          : `mreq_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

      const { spec: validatedSpec } = mergeAndValidatePreferences(
        createInitialProducerSpec(),
        (spec || {}) as Partial<ProducerSpec>
      );

      if (!validatedSpec.approvedLyrics?.trim()) {
        return res.status(400).json({ error: 'يجب اعتماد الكلمات أولاً قبل بدء الإنتاج.' });
      }

      const safeModel = ['lyria-4', 'lyria-3.5', 'lyria-3-clip-preview'].includes(targetModel)
        ? targetModel
        : 'lyria-4';

      // Optional Google Lyria 4 purely-instrumental reference audio validation
      let validatedInstrumentalRef: InstrumentalReferenceAudioInput | undefined;
      if (instrumentalReferenceAudio && typeof instrumentalReferenceAudio === 'object') {
        const rawRef = instrumentalReferenceAudio as Record<string, unknown>;
        if (safeModel !== 'lyria-4') {
          return res.status(400).json({
            error: 'ميزة المرجع الصوتي الآلي (Instrumental Reference Audio) حصرية لنموذج Google Lyria 4.',
            code: 'LYRIA4_REFERENCE_ONLY',
          });
        }
        if (rawRef.confirmedInstrumentalOnly !== true) {
          return res.status(400).json({
            error: 'يجب تأكيد أن الملف المرجعي آلي بالكامل وخالٍ من الغناء أو الكلام (متطلب رسمي من Google Lyria 4).',
            code: 'INSTRUMENTAL_CONFIRMATION_REQUIRED',
          });
        }
        const normalizedMime = normalizeInstrumentalAudioMime(
          typeof rawRef.mimeType === 'string' ? rawRef.mimeType : ''
        );
        if (!normalizedMime) {
          return res.status(400).json({
            error: 'صيغة المرجع الصوتي غير مدعومة. الصيغ المدعومة هي MP3 و WAV فقط.',
            code: 'UNSUPPORTED_REFERENCE_MIME',
          });
        }
        const rawBase64 = typeof rawRef.base64 === 'string' ? rawRef.base64.trim() : '';
        const cleanedBase64 = rawBase64.replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '');
        if (!cleanedBase64 || !/^[A-Za-z0-9+/=\s]+$/.test(cleanedBase64)) {
          return res.status(400).json({
            error: 'بيانات الملف الصوتي المرجعي غير صالحة.',
            code: 'INVALID_REFERENCE_BASE64',
          });
        }
        const decodedBytes = Buffer.from(cleanedBase64, 'base64');
        if (decodedBytes.length < 4 * 1024 || decodedBytes.length > 14 * 1024 * 1024) {
          return res.status(400).json({
            error: 'حجم المرجع الصوتي الآلي يجب أن يكون بين 4 كيلوبايت و 14 ميجابايت.',
            code: 'REFERENCE_SIZE_OUT_OF_RANGE',
          });
        }
        const referenceMode =
          rawRef.referenceMode === 'timeline_locked' ? 'timeline_locked' : 'style_reference';
        const safeFileName =
          typeof rawRef.fileName === 'string' && rawRef.fileName.trim()
            ? rawRef.fileName.trim().slice(0, 120)
            : `reference.${normalizedMime === 'audio/wav' ? 'wav' : 'mp3'}`;

        validatedInstrumentalRef = {
          base64: cleanedBase64,
          mimeType: normalizedMime,
          fileName: safeFileName,
          referenceMode,
          confirmedInstrumentalOnly: true,
        };
      }

      const safeSlot: PreviewSlotNumber | undefined =
        previewSlot === 1 || previewSlot === 2 || previewSlot === 3 ? previewSlot : undefined;

      const cleanIdempotencyKey =
        typeof idempotencyKey === 'string' && /^[a-zA-Z0-9_:-]{6,120}$/.test(idempotencyKey.trim())
          ? idempotencyKey.trim()
          : undefined;

      const engineSettings = lyriaProviderAdapter.getEngineSettings();
      const useMockTest =
        lyriaProviderAdapter.isMockTestModeAllowed() &&
        (mockTestMode === true || (mockTestMode !== false && engineSettings.mockModeEnabled));

      const output = await musicGenerationManager.runGeneration({
        ownerId: verifiedUid,
        musicRequestId: cleanReqId,
        spec: validatedSpec,
        userApproved: true,
        versionNumber: Number(versionNumber) || 1,
        targetModel: safeModel,
        existingPrompt:
          existingPrompt && typeof existingPrompt?.fullPromptEn === 'string'
            ? existingPrompt
            : undefined,
        previewSlot: safeSlot,
        idempotencyKey: cleanIdempotencyKey,
        instrumentalReferenceAudio: validatedInstrumentalRef,
        // Strictly forbidden: never auto-fallback to another paid model or auto-retry
        allowFallbackToLyria35: false,
        mockTestMode: useMockTest,
        mockSimulateFailure: Boolean(useMockTest && mockSimulateFailure === true),
      });

      const summary = musicGenerationManager.listPreviewsSummaryForRequest(
        cleanReqId,
        verifiedUid,
        isAdminRole(req.auth!.role)
      );

      return res.json({
        ok: true,
        musicRequestId: cleanReqId,
        ...output,
        quotaSummary: {
          realPreviewCount: summary.realPreviewCount,
          mockPreviewCount: summary.mockPreviewCount,
          maxRealPreviews: summary.maxRealPreviews,
        },
      });
    } catch (err) {
      console.error('Producer generate error:', err);
      return res.status(500).json({ error: 'تعذر تنفيذ طلب الإنتاج حالياً.' });
    }
  });

  // Google Lyria 4 Multi-Turn Studio Editing (Inpaint, Extend, Stem Edit, Targeted Lyric Edit via previous_interaction_id)
  app.post('/api/producer/lyria4/edit', requireAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const verifiedUid = req.auth!.uid;
      const isAdmin = isAdminRole(req.auth!.role);
      const {
        musicRequestId,
        spec,
        userApproved,
        versionNumber,
        previousInteractionId,
        operation,
        startSec,
        endSec,
        extendDirection,
        stemAction,
        targetStem,
        instructionAr,
        updatedLyrics,
        previewSlot,
        idempotencyKey,
        mockTestMode,
      } = req.body || {};

      if (userApproved !== true) {
        return res.status(400).json({
          error: 'يجب تأكيد تنفيذ التعديل الصوتي صراحةً قبل الإرسال إلى Google Lyria 4.',
          code: 'USER_APPROVAL_REQUIRED',
        });
      }

      const cleanInteractionId =
        typeof previousInteractionId === 'string' ? previousInteractionId.trim() : '';
      if (!cleanInteractionId || cleanInteractionId.length < 4 || cleanInteractionId.length > 200) {
        return res.status(400).json({
          error: 'معرّف جلسة Google Lyria 4 (previous_interaction_id) مطلوب للتعديل متعدد الأدوار.',
          code: 'PREVIOUS_INTERACTION_ID_REQUIRED',
        });
      }

      // Multi-user session isolation: verify the requester owns a preview produced with this interaction ID
      const ownedSourcePreview = musicGenerationManager.findOwnedPreviewByInteractionId(
        cleanInteractionId,
        verifiedUid,
        isAdmin
      );
      if (!ownedSourcePreview) {
        return res.status(403).json({
          error: 'جلسة التعديل غير موجودة أو لا تنتمي إلى حسابك (عزل جلسات Google Lyria 4).',
          code: 'LYRIA_INTERACTION_OWNERSHIP_DENIED',
        });
      }

      const validOps: Lyria4StudioEditOperation[] = [
        'inpaint_section',
        'extend_song',
        'stem_edit',
        'edit_lyrics_section',
      ];
      if (!validOps.includes(operation)) {
        return res.status(400).json({
          error: 'نوع التعديل غير مدعوم. العمليات المدعومة: inpaint_section, extend_song, stem_edit, edit_lyrics_section.',
          code: 'INVALID_EDIT_OPERATION',
        });
      }

      const validStemActions: Lyria4StemAction[] = ['isolate', 'remove', 'add', 'swap'];
      const validStemTargets: Lyria4StemTarget[] = [
        'vocals',
        'drums',
        'oud',
        'strings',
        'chorus',
        'bass',
      ];
      const safeStartSec = typeof startSec === 'number' && Number.isFinite(startSec) ? startSec : undefined;
      const safeEndSec = typeof endSec === 'number' && Number.isFinite(endSec) ? endSec : undefined;

      if (
        (operation === 'inpaint_section' || operation === 'edit_lyrics_section') &&
        (safeStartSec === undefined || safeEndSec === undefined || safeEndSec <= safeStartSec)
      ) {
        return res.status(400).json({
          error: 'يجب تحديد بداية ونهاية المقطع الزمني بشكل صحيح (ثانية النهاية أكبر من ثانية البداية).',
          code: 'INVALID_TIME_RANGE',
        });
      }

      const builtEdit = buildLyria4StudioEditPrompt({
        operation,
        startSec: safeStartSec,
        endSec: safeEndSec,
        extendDirection: extendDirection === 'prepend' ? 'prepend' : 'append',
        stemAction: validStemActions.includes(stemAction) ? stemAction : 'add',
        targetStem: validStemTargets.includes(targetStem) ? targetStem : 'drums',
        instructionAr: typeof instructionAr === 'string' ? instructionAr.slice(0, 500) : undefined,
        updatedLyrics: typeof updatedLyrics === 'string' ? updatedLyrics.slice(0, 1500) : undefined,
      });

      const cleanReqId =
        typeof musicRequestId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(musicRequestId)
          ? musicRequestId
          : ownedSourcePreview.musicRequestId;

      const { spec: validatedSpec } = mergeAndValidatePreferences(
        createInitialProducerSpec(),
        (spec || {}) as Partial<ProducerSpec>
      );

      if (!validatedSpec.approvedLyrics?.trim()) {
        return res.status(400).json({ error: 'يجب توفر كلمات معتمدة في مواصفات العمل.' });
      }

      const safeSlot: PreviewSlotNumber | undefined =
        previewSlot === 1 || previewSlot === 2 || previewSlot === 3 ? previewSlot : undefined;

      const cleanIdempotencyKey =
        typeof idempotencyKey === 'string' && /^[a-zA-Z0-9_:-]{6,120}$/.test(idempotencyKey.trim())
          ? idempotencyKey.trim()
          : undefined;

      const engineSettings = lyriaProviderAdapter.getEngineSettings();
      const useMockTest =
        lyriaProviderAdapter.isMockTestModeAllowed() &&
        (mockTestMode === true || (mockTestMode !== false && engineSettings.mockModeEnabled));

      const output = await musicGenerationManager.runGeneration({
        ownerId: verifiedUid,
        musicRequestId: cleanReqId,
        spec: validatedSpec,
        userApproved: true,
        versionNumber: Math.max(2, Number(versionNumber) || (ownedSourcePreview.promptVersionNumber + 1)),
        targetModel: 'lyria-4',
        reasonAr: builtEdit.labelAr,
        previousInteractionId: cleanInteractionId,
        editInstructionEn: builtEdit.editInstructionEn,
        previewSlot: safeSlot,
        idempotencyKey: cleanIdempotencyKey,
        allowFallbackToLyria35: false,
        mockTestMode: useMockTest,
      });

      const summary = musicGenerationManager.listPreviewsSummaryForRequest(
        cleanReqId,
        verifiedUid,
        isAdmin
      );

      return res.json({
        ok: true,
        musicRequestId: cleanReqId,
        operation,
        labelAr: builtEdit.labelAr,
        editInstructionEn: builtEdit.editInstructionEn,
        sourceInteractionId: cleanInteractionId,
        ...output,
        quotaSummary: {
          realPreviewCount: summary.realPreviewCount,
          mockPreviewCount: summary.mockPreviewCount,
          maxRealPreviews: summary.maxRealPreviews,
        },
      });
    } catch (err) {
      console.error('Producer Lyria 4 multi-turn edit error:', err);
      return res.status(500).json({ error: 'تعذر تنفيذ التعديل متعدد الأدوار على Google Lyria 4 حالياً.' });
    }
  });

  // Poll Live Production Job & Recover State After Disconnect (Owner/Admin RBAC)
  app.get('/api/producer/jobs/:jobId', requireAuth, rateLimit(60, 60_000), (req, res) => {
    const requesterUid = req.auth!.uid;
    const isAdmin = isAdminRole(req.auth!.role);
    const snapshot = musicGenerationManager.getJobSnapshot(req.params.jobId, requesterUid, isAdmin);
    if (!snapshot) {
      return res.status(404).json({
        error: 'عملية الإنتاج غير موجودة أو غير مصرح بالوصول إليها.',
        code: 'JOB_NOT_FOUND',
      });
    }
    return res.json({ ok: true, ...snapshot });
  });

  // List Isolated Real (Max 3) and Dev Mock QA Previews For A Music Request (Owner/Admin RBAC)
  app.get(
    '/api/producer/requests/:musicRequestId/previews',
    requireAuth,
    rateLimit(40, 60_000),
    (req, res) => {
      const requesterUid = req.auth!.uid;
      const isAdmin = isAdminRole(req.auth!.role);
      const summary = musicGenerationManager.listPreviewsSummaryForRequest(
        req.params.musicRequestId,
        requesterUid,
        isAdmin
      );
      return res.json({ ok: true, ...summary });
    }
  );

  // Rate A Generated Preview (1..5 Stars, Owner/Admin RBAC)
  app.post(
    '/api/producer/previews/:previewId/rate',
    requireAuth,
    rateLimit(30, 60_000),
    (req, res) => {
      const requesterUid = req.auth!.uid;
      const isAdmin = isAdminRole(req.auth!.role);
      const numRating = Number(req.body?.rating);
      if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
        return res.status(400).json({ error: 'يجب أن يكون التقييم رقماً صحيحاً بين 1 و 5 نجوم.' });
      }
      const updated = musicGenerationManager.ratePreview(
        req.params.previewId,
        requesterUid,
        numRating,
        isAdmin
      );
      if (!updated) {
        return res.status(404).json({ error: 'المعاينة غير موجودة أو غير مصرح بتقييمها.' });
      }
      return res.json({ ok: true, preview: updated });
    }
  );

  // Select Active Preview Slot (Owner/Admin RBAC)
  app.post(
    '/api/producer/previews/:previewId/select',
    requireAuth,
    rateLimit(30, 60_000),
    (req, res) => {
      const requesterUid = req.auth!.uid;
      const isAdmin = isAdminRole(req.auth!.role);
      const updated = musicGenerationManager.selectPreview(
        req.params.previewId,
        requesterUid,
        isAdmin
      );
      if (!updated) {
        return res.status(404).json({ error: 'المعاينة غير موجودة أو غير مصرح باختيارها.' });
      }
      return res.json({ ok: true, preview: updated });
    }
  );

  // Step 1 of Post-Listen Revision: Prepare Updated Spec + New Prompt Version WITHOUT Triggering Generation
  app.post('/api/producer/revise/prepare', requireAuth, rateLimit(20, 60_000), async (req, res) => {
    try {
      const {
        currentSpec,
        actionId,
        customNoteAr,
        targetMusicalStyle,
        nextVersionNumber,
        targetModel,
        previousInteractionId,
        mockTestMode,
      } = req.body || {};

      const validActions = REVISION_ACTIONS.map((a) => a.id);
      if (!validActions.includes(actionId)) {
        return res.status(400).json({ error: 'نوع التعديل المطلوب غير صالح.' });
      }

      const safeSpec: ProducerSpec = {
        ...createInitialProducerSpec(),
        ...((currentSpec || {}) as Partial<ProducerSpec>),
      };

      const safeModel = ['lyria-4', 'lyria-3.5', 'lyria-3-clip-preview'].includes(targetModel)
        ? targetModel
        : 'lyria-4';

      const validStyles = MUSICAL_STYLES.map((s) => s.id);
      const safeTargetStyle = validStyles.includes(targetMusicalStyle)
        ? (targetMusicalStyle as MusicalStyleId)
        : undefined;

      const engineSettings = lyriaProviderAdapter.getEngineSettings();
      const useMockTest =
        lyriaProviderAdapter.isMockTestModeAllowed() &&
        (mockTestMode === true || (mockTestMode !== false && engineSettings.mockModeEnabled));

      const plan = await musicRevisionManager.prepareRevision({
        currentSpec: safeSpec,
        actionId: actionId as RevisionActionId,
        customNoteAr: typeof customNoteAr === 'string' ? customNoteAr.slice(0, 300) : undefined,
        targetMusicalStyle: safeTargetStyle,
        nextVersionNumber: Math.max(2, Number(nextVersionNumber) || 2),
        targetModel: safeModel,
        previousInteractionId:
          typeof previousInteractionId === 'string' ? previousInteractionId.slice(0, 180) : undefined,
        mockTestMode: useMockTest,
      });

      return res.json({ ok: true, plan });
    } catch (err) {
      console.error('Producer revise prepare error:', err);
      return res.status(500).json({ error: 'تعذر تجهيز معاينة التعديل حالياً.' });
    }
  });

  // Step 2 of Post-Listen Revision: Execute Revision ONLY After Explicit User Confirmation
  app.post('/api/producer/revise', requireAuth, rateLimit(15, 60_000), async (req, res) => {
    try {
      const verifiedUid = req.auth!.uid;
      const {
        musicRequestId,
        currentSpec,
        actionId,
        customNoteAr,
        targetMusicalStyle,
        nextVersionNumber,
        targetModel,
        previousInteractionId,
        userApproved,
        previewSlot,
        idempotencyKey,
        allowFallbackToLyria35,
        mockTestMode,
      } = req.body || {};

      if (userApproved !== true) {
        return res.status(400).json({
          error: 'يجب موافقة المستخدم صراحةً على التعديل قبل بدء إعادة الإنتاج.',
          code: 'USER_APPROVAL_REQUIRED',
        });
      }

      const validActions = REVISION_ACTIONS.map((a) => a.id);
      if (!validActions.includes(actionId)) {
        return res.status(400).json({ error: 'نوع التعديل المطلوب غير صالح.' });
      }

      const cleanReqId =
        typeof musicRequestId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(musicRequestId)
          ? musicRequestId
          : `mreq_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

      const safeSpec: ProducerSpec = {
        ...createInitialProducerSpec(),
        ...((currentSpec || {}) as Partial<ProducerSpec>),
      };

      const safeModel = ['lyria-4', 'lyria-3.5', 'lyria-3-clip-preview'].includes(targetModel)
        ? targetModel
        : 'lyria-4';

      const validStyles = MUSICAL_STYLES.map((s) => s.id);
      const safeTargetStyle = validStyles.includes(targetMusicalStyle)
        ? (targetMusicalStyle as MusicalStyleId)
        : undefined;

      const safeSlot: PreviewSlotNumber | undefined =
        previewSlot === 1 || previewSlot === 2 || previewSlot === 3 ? previewSlot : undefined;

      const cleanIdempotencyKey =
        typeof idempotencyKey === 'string' && /^[a-zA-Z0-9_:-]{6,120}$/.test(idempotencyKey.trim())
          ? idempotencyKey.trim()
          : undefined;

      const engineSettings = lyriaProviderAdapter.getEngineSettings();
      const useMockTest =
        lyriaProviderAdapter.isMockTestModeAllowed() &&
        (mockTestMode === true || (mockTestMode !== false && engineSettings.mockModeEnabled));

      const revision = await musicRevisionManager.applyRevision({
        ownerId: verifiedUid,
        musicRequestId: cleanReqId,
        currentSpec: safeSpec,
        actionId: actionId as RevisionActionId,
        customNoteAr: typeof customNoteAr === 'string' ? customNoteAr.slice(0, 300) : undefined,
        targetMusicalStyle: safeTargetStyle,
        nextVersionNumber: Math.max(2, Number(nextVersionNumber) || 2),
        targetModel: safeModel,
        previousInteractionId:
          typeof previousInteractionId === 'string' ? previousInteractionId.slice(0, 180) : undefined,
        userApproved: true,
        previewSlot: safeSlot,
        idempotencyKey: cleanIdempotencyKey,
        // Strictly forbidden: never auto-fallback to another paid model or auto-retry
        allowFallbackToLyria35: false,
        mockTestMode: useMockTest,
      });

      const summary = musicGenerationManager.listPreviewsSummaryForRequest(
        cleanReqId,
        verifiedUid,
        isAdminRole(req.auth!.role)
      );

      return res.json({
        ok: true,
        musicRequestId: cleanReqId,
        revision,
        quotaSummary: {
          realPreviewCount: summary.realPreviewCount,
          mockPreviewCount: summary.mockPreviewCount,
          maxRealPreviews: summary.maxRealPreviews,
        },
      });
    } catch (err) {
      console.error('Producer revise error:', err);
      return res.status(500).json({ error: 'تعذر تجهيز التعديل المطلوب حالياً.' });
    }
  });

  // Secure Binary Preview Stream for Google Lyria Assets (Authenticated + Owner/Admin RBAC; Inline Preview Only in Phase 3)
  app.get('/api/producer/assets/:assetId', requireAuth, async (req, res) => {
    const requesterUid = req.auth!.uid;
    const isAdmin = isAdminRole(req.auth!.role);
    const readRes = await audioAssetManager.readLyriaAudio({
      assetId: req.params.assetId,
      requesterUid,
      isAdmin,
    });
    if (!readRes.ok) {
      return res.status(readRes.status).json({ error: readRes.error, code: readRes.code });
    }
    // Phase 3 Policy: In-app audio preview streaming only (commercial final downloads remain disabled)
    return sendAudioWithRangeSupport(req, res, readRes.buffer, 'inline', readRes.record.mimeType);
  });

  // =========================================================================
  // 17B. SHEELATI AI MUSIC ENGINE (Unified Multi-Engine Layer + ACE-Step 1.5)
  // =========================================================================

  // List available engines (Google Lyria 4 + ACE-Step 1.5) with honest independent status & catalog
  app.get('/api/music-engine/providers', optionalAuth, rateLimit(40, 60_000), async (req, res) => {
    try {
      const liveCheck = String(req.query.live || '') === '1';
      const snapshot = await unifiedMusicEngineService.getProvidersSnapshot({
        liveHealthCheck: liveCheck,
      });
      return res.json({ ok: true, ...snapshot });
    } catch (err) {
      console.error('Music engine providers error:', err);
      return res.status(500).json({ error: 'تعذر تحميل حالة محركات التوليد الموسيقي.' });
    }
  });

  // Submit a real ACE-Step 1.5 generation job (3 independent previews by default, queued & idempotent)
  app.post('/api/music-engine/ace-step/generate', requireAuth, rateLimit(12, 60_000), async (req, res) => {
    try {
      const body = (req.body || {}) as Partial<AceStepGenerationInput>;
      const payload: AceStepGenerationInput = {
        title: String(body.title || 'عمل عربي جديد').trim().slice(0, 140),
        musicRequestId: typeof body.musicRequestId === 'string' ? body.musicRequestId : undefined,
        productionType: body.productionType || 'shayla',
        regionalStyle: body.regionalStyle || 'najdi',
        dialect: String(body.dialect || 'سعودية خليجية').slice(0, 80),
        voiceGender: body.voiceGender === 'female_licensed' ? 'female_licensed' : 'male_licensed',
        bpm: Number.isFinite(Number(body.bpm)) ? Math.max(60, Math.min(180, Number(body.bpm))) : 105,
        maqam: body.maqam || 'Bayati',
        energyLevel: body.energyLevel || 'balanced',
        vocalPower: body.vocalPower || 'strong_resonant',
        singingStyle: body.singingStyle || 'lead_with_raddat',
        arrangementStyle: body.arrangementStyle || 'khaleeji_modern_full',
        instruments: Array.isArray(body.instruments)
          ? body.instruments.filter((x): x is string => typeof x === 'string').slice(0, 12)
          : [],
        excludedInstruments: Array.isArray(body.excludedInstruments)
          ? body.excludedInstruments.filter((x): x is string => typeof x === 'string').slice(0, 12)
          : [],
        lyrics: String(body.lyrics || ''),
        durationSec: Number.isFinite(Number(body.durationSec))
          ? Math.max(15, Math.min(240, Number(body.durationSec)))
          : 45,
        audioFormat: body.audioFormat === 'wav' ? 'wav' : 'mp3',
        previewCount: body.previewCount === 1 ? 1 : 3,
        targetSlot:
          body.targetSlot === 1 || body.targetSlot === 2 || body.targetSlot === 3
            ? body.targetSlot
            : undefined,
        postProcessing: body.postProcessing,
        idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
        customNotes: typeof body.customNotes === 'string' ? body.customNotes.slice(0, 500) : undefined,
      };

      const result = await unifiedMusicEngineService.submitAceStepGeneration({
        ownerId: req.auth!.uid,
        payload,
      });

      if (!result.ok) {
        return res.status(result.status).json({
          ok: false,
          code: result.code,
          error: result.error,
        });
      }

      return res.status(result.deduplicated ? 200 : 202).json({
        ok: true,
        deduplicated: result.deduplicated,
        job: result.job,
      });
    } catch (err) {
      console.error('ACE-Step generate route error:', err);
      return res.status(500).json({ error: 'تعذر بدء مهمة التوليد عبر ACE-Step 1.5.' });
    }
  });

  // List authenticated user's ACE-Step 1.5 jobs (strictly isolated to owner)
  app.get('/api/music-engine/jobs', requireAuth, rateLimit(40, 60_000), (req, res) => {
    const jobs = unifiedMusicJobManager.listJobsForUser(req.auth!.uid, 20);
    return res.json({ ok: true, jobs });
  });

  // Poll a specific job's real status & per-preview states (Owner/Admin RBAC)
  app.get('/api/music-engine/jobs/:jobId', requireAuth, rateLimit(120, 60_000), (req, res) => {
    const authRes = unifiedMusicJobManager.getAuthorizedJob({
      jobId: req.params.jobId,
      requesterUid: req.auth!.uid,
      isAdmin: isAdminRole(req.auth!.role),
    });
    if (!authRes.ok) {
      return res.status(authRes.status).json({ ok: false, error: authRes.error });
    }
    return res.json({ ok: true, job: authRes.job });
  });

  // Cancel a queued or in-flight ACE-Step 1.5 generation job (Owner/Admin RBAC)
  app.post('/api/music-engine/jobs/:jobId/cancel', requireAuth, rateLimit(30, 60_000), (req, res) => {
    const cancelRes = unifiedMusicJobManager.cancelJob({
      jobId: req.params.jobId,
      requesterUid: req.auth!.uid,
      isAdmin: isAdminRole(req.auth!.role),
    });
    if (!cancelRes.ok) {
      return res.status(cancelRes.status).json({ ok: false, error: cancelRes.error });
    }
    return res.json({ ok: true, job: cancelRes.job });
  });

  // Independently regenerate ONE preview slot (1, 2, or 3) with a new seed (Owner/Admin RBAC)
  app.post(
    '/api/music-engine/jobs/:jobId/previews/:slot/regenerate',
    requireAuth,
    rateLimit(15, 60_000),
    async (req, res) => {
      const slotNum = Number(req.params.slot);
      if (slotNum !== 1 && slotNum !== 2 && slotNum !== 3) {
        return res.status(400).json({ ok: false, error: 'رقم المعاينة يجب أن يكون 1 أو 2 أو 3.' });
      }
      const regenRes = await unifiedMusicEngineService.regenerateSinglePreview({
        jobId: req.params.jobId,
        slot: slotNum as PreviewSlotIndex,
        requesterUid: req.auth!.uid,
        isAdmin: isAdminRole(req.auth!.role),
      });
      if (!regenRes.ok) {
        return res.status(regenRes.status).json({
          ok: false,
          code: regenRes.code,
          error: regenRes.error,
        });
      }
      return res.status(202).json({ ok: true, job: regenRes.job });
    }
  );

  // Listening-only secure audio stream for unified engine previews (Owner/Admin RBAC, inline only)
  app.get('/api/music-engine/assets/:assetId', requireAuth, async (req, res) => {
    const readRes = await musicEngineAudioAssetManager.readOwnerScopedAudio({
      assetId: req.params.assetId,
      requesterUid: req.auth!.uid,
      isAdmin: isAdminRole(req.auth!.role),
    });
    if (!readRes.ok) {
      return res.status(readRes.status).json({ error: readRes.error, code: readRes.code });
    }
    // Strictly inline listening-only preview (no attachment/free final-master download)
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Sheelati-Preview-Mode', 'listening-only');
    return sendAudioWithRangeSupport(req, res, readRes.buffer, 'inline', readRes.record.mimeType);
  });

  // Admin: Detailed status, masked endpoint, GPU info, stats, and recent jobs for ACE-Step 1.5
  app.get('/api/admin/music-engine/status', ...requireAdmin, rateLimit(30, 60_000), async (_req, res) => {
    try {
      const status = await unifiedMusicEngineService.getAdminStatus();
      return res.json({ ok: true, status });
    } catch (err) {
      console.error('Admin music engine status error:', err);
      return res.status(500).json({ error: 'تعذر تحميل حالة محرك ACE-Step 1.5.' });
    }
  });

  // Admin: Enable or Disable ACE-Step 1.5 independently without affecting Lyria 4
  app.post('/api/admin/music-engine/ace-step/toggle', ...requireAdmin, rateLimit(20, 60_000), async (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    const stats = unifiedMusicEngineService.setAceStepEnabled(enabled);
    const health = await unifiedMusicEngineService.testAceStepConnection();
    return res.json({ ok: true, enabled: stats.enabled, stats, health });
  });

  // Admin: Live connection test against configured ACE-Step 1.5 server (/health + /v1/models)
  app.post(
    '/api/admin/music-engine/ace-step/test-connection',
    ...requireAdmin,
    rateLimit(15, 60_000),
    async (_req, res) => {
      try {
        const health = await unifiedMusicEngineService.testAceStepConnection();
        return res.json({ ok: true, health });
      } catch (err) {
        console.error('Admin ACE-Step test connection error:', err);
        return res.status(500).json({ error: 'تعذر تنفيذ اختبار الاتصال بخادم ACE-Step 1.5.' });
      }
    }
  );

  // Admin: Real single-preview Arabic singing generation test against ACE-Step 1.5 (ZERO mock fallback)
  app.post(
    '/api/admin/music-engine/ace-step/test-generate',
    ...requireAdmin,
    rateLimit(6, 60_000),
    async (req, res) => {
      try {
        const result = await unifiedMusicEngineService.submitAceStepGeneration({
          ownerId: req.auth!.uid,
          isAdminTest: true,
          payload: {
            title: 'اختبار توليد حي — ACE-Step 1.5',
            productionType: 'shayla',
            regionalStyle: 'yanbuawi',
            dialect: 'حجازية ينبعاوية',
            voiceGender: 'male_licensed',
            bpm: 108,
            maqam: 'Bayati',
            energyLevel: 'energetic',
            vocalPower: 'strong_resonant',
            singingStyle: 'lead_with_raddat',
            arrangementStyle: 'yanbuawi_simsimiyya_folk',
            instruments: ['سمسمية', 'دف', 'تصفيق'],
            lyrics:
              'يا بَحْرَ يَنْبُعْ هَاتِ صَوْتَ السَّمَارِي\nوَاللَّيْلُ يَضْوِي بِالفَرَحْ وَالأَمَانِي\nغَنِّي شِيلَتِي بِالعِزِّ وَالفَخْرِ سَارِي\nعَلَى نَغَمْ صَافِي وَصَوْتٍ يَمَانِي',
            durationSec: 25,
            audioFormat: 'mp3',
            previewCount: 1,
            targetSlot: 1,
          },
        });

        if (!result.ok) {
          return res.status(result.status).json({
            ok: false,
            code: result.code,
            error: result.error,
          });
        }

        return res.status(202).json({
          ok: true,
          job: result.job,
        });
      } catch (err) {
        console.error('Admin ACE-Step test generate error:', err);
        return res.status(500).json({ error: 'تعذر بدء اختبار التوليد الحي عبر ACE-Step 1.5.' });
      }
    }
  );

  // 18. Explicit JSON Health Check
  app.get('/api/health', (_req, res) => {
    return res.json({ ok: true, status: 'healthy', timestamp: new Date().toISOString() });
  });

  // 19. Strict JSON 404 catch-all for any unmatched /api/* route (prevents Vite HTML fallback)
  app.use('/api', (_req, res) => {
    return res.status(404).json({
      error: 'نقطة النهاية المطلوبة غير موجودة على الخادم.',
      code: 'API_ROUTE_NOT_FOUND',
    });
  });

  // 20. Strict JSON Error Handler for API routes (prevents Express HTML error pages)
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        return next(err);
      }
      if (req.path.startsWith('/api')) {
        const msg = err instanceof Error ? err.message : 'Internal server error';
        const status =
          typeof (err as { status?: number })?.status === 'number'
            ? (err as { status: number }).status
            : 500;
        console.error('API middleware error:', msg);
        return res.status(status).json({
          error:
            status === 400
              ? 'تعذر قراءة بيانات الطلب (تنسيق غير صالح).'
              : 'حدث خطأ مؤقت على الخادم. يرجى المحاولة مجدداً.',
          code: 'API_INTERNAL_ERROR',
        });
      }
      return next(err);
    }
  );

  return app;
}

async function startServer() {
  const app = createApiApp();
  const PORT = 3000;

  // Mount Vite middleware in dev or serve static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SHEELATI AI server listening on http://0.0.0.0:${PORT}`);
  });
}

// Start HTTP server only when executed directly (allows isolated test harnesses to import createApiApp cleanly)
const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
