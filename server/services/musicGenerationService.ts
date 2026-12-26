import crypto from 'crypto';
import { signAudioToken, verifyAudioToken } from '../providers/audioProvider';
import {
  getActiveMusicAdapter,
  getProviderAdapter,
  getProviderRegistryState,
  setActiveProviderId,
  setProviderEnabled,
} from '../providers/adapters/providerRegistry';
import {
  AudioGenerationError,
  AudioGenerationErrorCode,
  GenerationMode,
  ProviderCapabilities,
  ProviderMode,
} from '../providers/adapters/types';
import { PreviewVariant, ShaylaGenerationParams } from '../providers/types';
import {
  analyzeAndStructureArabicLyrics,
  formatLyricsForMusicProvider,
  StructuredShaylaLyrics,
} from './arabicLyricsEngine';
import { buildVariantMusicalDirection, getControlAccuracyMatrix } from './gulfStyleEngine';
import {
  createPersistentMapStore,
  createPersistentSingletonStore,
} from './persistentStore';
import {
  getPrivateStorageStats,
  getRetentionPolicyHours,
  readPrivateAudioAsset,
  savePrivateAudioAsset,
  setRetentionPolicyHours,
} from './privateAudioStorage';
import { resolveVoiceProfileStrict, STANDARDIZED_VOICE_PROFILES } from './voiceProfileEngine';

export type Phase2JobStage =
  | 'pending'
  | 'processing'
  | 'ready'
  | 'partial_failure'
  | 'quota_exceeded'
  | 'failed'
  | 'cancelled';

export type PreviewSlotStatus =
  | 'pending'
  | 'processing'
  | 'ready'
  | 'failed'
  | 'quota_exceeded'
  | 'cancelled';

export interface Phase2PreviewItem {
  previewId: string;
  variant: PreviewVariant;
  status: PreviewSlotStatus;
  labelAr: string;
  labelEn: string;
  styleDescriptionAr: string;
  styleDescriptionEn: string;
  durationSec: number;
  waveform: number[];
  previewToken: string;
  previewUrl: string;
  expiresAt: number;
  assetId: string;
  storageProvider?: string;
  mimeType: 'audio/wav' | 'audio/mpeg';
  audioSeed: string;
  providerId: string;
  providerMode: 'demo' | 'live';
  engineMode: ProviderMode;
  isTrueSinging: boolean;
  generationMode: GenerationMode;
  vocalEffectLabel: 'none' | 'stereo_doubling';
  lyricsPreservedChars?: number;
  lyricsTruncated?: boolean;
  bpm: number;
  maqam: string;
  regionalStyle: string;
  vocalId?: string;
  vocalProfileId: string;
  hasArtistVocal: boolean;
  estimatedCostUsd: number;
  generationTimeMs: number;
  errorCode?: AudioGenerationErrorCode;
  errorMessage?: string;
  retryCount: number;
}

export interface Phase2GenerationJob {
  jobId: string;
  ownerId: string;
  projectId: string;
  title: string;
  providerId: string;
  providerName: string;
  providerMode: 'demo' | 'live';
  engineMode: ProviderMode;
  isTrueSinging: boolean;
  generationMode: GenerationMode;
  status: Phase2JobStage;
  previewStatuses: Record<PreviewVariant, PreviewSlotStatus>;
  previews: Phase2PreviewItem[];
  structuredLyricsSummary?: {
    detectedDialectAr: string;
    estimatedMeterAr: string;
    rhymePatternAr: string;
    sectionCount: number;
    ambiguityCount: number;
    totalLyricsChars: number;
    lyricsTruncated: false;
  };
  aiPromptUsed: string;
  estimatedCostUsd: number;
  failedCostUsd: number;
  totalDurationMs: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  errorCode?: AudioGenerationErrorCode;
  errorMessage?: string;
}

export interface MusicEngineLimitsConfig {
  maxDurationSec: number;
  maxSimultaneousJobs: number;
  dailyUserQuota: number;
  maxRetriesPerPreview: number;
  audioRetentionHours: number;
}

interface FailedGenerationLogEntry {
  id: string;
  jobId: string;
  ownerId: string;
  providerId: string;
  variant: PreviewVariant | 'ALL';
  errorCode?: string;
  error: string;
  estimatedLostCostUsd: number;
  timestamp: string;
}

// Persistent stores shared cleanly across restarts and separate server instances
const limitsStore = createPersistentSingletonStore<MusicEngineLimitsConfig>('music_engine_limits', {
  maxDurationSec: 45,
  maxSimultaneousJobs: 4,
  dailyUserQuota: 15,
  maxRetriesPerPreview: 1,
  audioRetentionHours: getRetentionPolicyHours(),
});

const jobsStore = createPersistentMapStore<Phase2GenerationJob>('generation_jobs');
const userDailyUsageStore = createPersistentMapStore<{ dateKey: string; count: number }>('user_daily_usage');
const failedLogsStore = createPersistentSingletonStore<{ items: FailedGenerationLogEntry[] }>(
  'failed_generation_logs',
  { items: [] }
);

const abortControllers = new Map<string, AbortController>();

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getActiveJobCount(): number {
  let count = 0;
  for (const job of jobsStore.values()) {
    if (job.status === 'pending' || job.status === 'processing') {
      count++;
    }
  }
  return count;
}

function checkAndIncrementDailyQuota(userId: string): { allowed: boolean; used: number; limit: number } {
  const limits = limitsStore.get();
  const today = getTodayKey();
  const current = userDailyUsageStore.get(userId);
  if (!current || current.dateKey !== today) {
    userDailyUsageStore.set(userId, { dateKey: today, count: 1 });
    return { allowed: true, used: 1, limit: limits.dailyUserQuota };
  }
  if (current.count >= limits.dailyUserQuota) {
    return { allowed: false, used: current.count, limit: limits.dailyUserQuota };
  }
  const updated = { dateKey: today, count: current.count + 1 };
  userDailyUsageStore.set(userId, updated);
  return { allowed: true, used: updated.count, limit: limits.dailyUserQuota };
}

function appendFailedLog(entry: FailedGenerationLogEntry) {
  const current = failedLogsStore.get().items || [];
  const next = [entry, ...current].slice(0, 80);
  failedLogsStore.set({ items: next });
}

function mintPrivatePreviewToken(input: {
  assetId: string;
  ownerId: string;
  projectId: string;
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
}) {
  const expiresAt = Date.now() + 30 * 60 * 1000;
  const previewToken = signAudioToken({
    kind: 'preview',
    projectId: input.projectId,
    userId: input.ownerId,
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
    assetId: input.assetId,
    exp: expiresAt,
  });

  return {
    previewToken,
    previewUrl: `/api/audio/preview/${encodeURIComponent(previewToken)}`,
    expiresAt,
  };
}

class MusicGenerationServiceImpl {
  /**
   * 1. generateShaylaPreviews()
   * Generates three distinct previews (A, B, C) via the active adapter.
   * Priority 3 guarantees:
   * - Never marks a preview 'ready' when a required vocal stem is missing or quota is exceeded.
   * - Explicitly classifies job & preview states: pending, processing, ready, failed, quota_exceeded, partial_failure, cancelled.
   * - Persists jobs & private audio assets atomically across server restarts.
   */
  async generateShaylaPreviews(
    params: ShaylaGenerationParams & {
      preferredProviderId?: string;
      useApprovedTashkeel?: boolean;
      variantDirections?: Partial<Record<PreviewVariant, string>>;
    }
  ): Promise<Phase2GenerationJob> {
    const limits = limitsStore.get();
    if (getActiveJobCount() >= limits.maxSimultaneousJobs) {
      throw new Error(
        `MAX_CONCURRENCY_REACHED: هناك ${limits.maxSimultaneousJobs} عمليات توليد نشطة حالياً. يرجى الانتظار بضع ثوانٍ والمحاولة مجدداً.`
      );
    }

    const adapter =
      (params.preferredProviderId &&
        getProviderAdapter(params.preferredProviderId)?.isConfigured() &&
        getProviderAdapter(params.preferredProviderId)) ||
      getActiveMusicAdapter();

    // Strict voice profile validation before consuming quota (Priority 5)
    if (!params.instrumentalOnly) {
      const voiceCheck = resolveVoiceProfileStrict(
        params.vocalProfileId || 'male_deep_powerful',
        adapter.id
      );
      if (!voiceCheck.ok) {
        throw new AudioGenerationError(voiceCheck.code, voiceCheck.error, false);
      }
    }

    const quota = checkAndIncrementDailyQuota(params.userId);
    if (!quota.allowed) {
      throw new Error(
        `DAILY_QUOTA_EXCEEDED: لقد استهلكت الحد اليومي المسموح به (${quota.limit} عمليات توليد يومياً).`
      );
    }

    const jobId = `job_${crypto.randomBytes(6).toString('hex')}`;
    const startedAt = Date.now();
    const controller = new AbortController();
    abortControllers.set(jobId, controller);

    const structuredLyrics: StructuredShaylaLyrics = await analyzeAndStructureArabicLyrics({
      lyrics: params.lyrics,
      dialect: params.dialect,
      category: params.category,
    });

    const formattedLyrics = formatLyricsForMusicProvider(
      structuredLyrics,
      Boolean(params.useApprovedTashkeel),
      adapter.id
    );

    const targetDuration = Math.min(
      limits.maxDurationSec,
      Math.max(18, params.production?.durationSec || 24)
    );

    const initialMode: GenerationMode = params.instrumentalOnly
      ? 'instrumental_preview'
      : adapter.getCapabilities().supportsTrueMelodicSinging
      ? 'melodic_singing'
      : 'spoken_poetry_with_music';

    const job: Phase2GenerationJob = {
      jobId,
      ownerId: params.userId,
      projectId: params.projectId,
      title: params.title || 'شيلة جديدة',
      providerId: adapter.id,
      providerName: adapter.name,
      providerMode: adapter.mode === 'real_ai' ? 'live' : 'demo',
      engineMode: adapter.mode,
      isTrueSinging: adapter.getCapabilities().supportsTrueMelodicSinging,
      generationMode: initialMode,
      status: 'processing',
      previewStatuses: { A: 'pending', B: 'pending', C: 'pending' },
      previews: [],
      structuredLyricsSummary: {
        detectedDialectAr: structuredLyrics.detectedDialectAr,
        estimatedMeterAr: structuredLyrics.estimatedMeterAr,
        rhymePatternAr: structuredLyrics.rhymePatternAr,
        sectionCount: structuredLyrics.sections.length,
        ambiguityCount: structuredLyrics.pronunciationAmbiguities.length,
        totalLyricsChars: formattedLyrics.length,
        lyricsTruncated: false,
      },
      aiPromptUsed:
        params.aiDirectionPrompt ||
        `Saudi Shayla | Provider: ${adapter.id} | Regional: ${params.regionalStyle} | Maqam: ${params.maqam} | Mood: ${params.mood} | BPM: ${params.bpm}`,
      estimatedCostUsd: 0,
      failedCostUsd: 0,
      totalDurationMs: 0,
      createdAt: new Date(startedAt).toISOString(),
      updatedAt: new Date(startedAt).toISOString(),
    };

    jobsStore.set(jobId, job);

    const variants: PreviewVariant[] = ['A', 'B', 'C'];
    let readyCount = 0;
    let quotaExceededCount = 0;

    try {
      for (const variant of variants) {
        if (controller.signal.aborted) {
          job.previewStatuses[variant] = 'cancelled';
          jobsStore.set(jobId, job);
          continue;
        }

        job.previewStatuses[variant] = 'processing';
        job.updatedAt = new Date().toISOString();
        jobsStore.set(jobId, job);

        const direction = buildVariantMusicalDirection(variant, params, structuredLyrics);
        if (params.variantDirections?.[variant]) {
          direction.styleDescriptionAr = params.variantDirections[variant]!;
        }

        let attempt = 0;
        let produced: Phase2PreviewItem | null = null;
        let lastErr = '';
        let lastErrCode: AudioGenerationErrorCode = 'PROVIDER_FAILED';

        while (attempt <= limits.maxRetriesPerPreview && !produced) {
          const variantStart = Date.now();
          try {
            const output = await adapter.generateSinglePreview({
              jobId,
              variant,
              params,
              direction,
              structuredLyrics,
              formattedLyrics,
              durationSec: targetDuration,
              signal: controller.signal,
            });

            // Defensive Priority 3 guard: refuse to mark ready if non-instrumental preview lacks vocal stem
            if (!params.instrumentalOnly && !output.hasArtistVocal) {
              throw new AudioGenerationError(
                'VOCAL_STEM_MISSING',
                'المسار الصوتي المطلوب غير متوفر لهذه المعاينة — لا يمكن اعتماد معاينة آلية بديلة.',
                true
              );
            }

            const stored = await savePrivateAudioAsset({
              ownerId: params.userId,
              projectId: params.projectId,
              jobId,
              variant,
              providerId: adapter.id,
              kind: 'preview',
              buffer: output.buffer,
              mimeType: output.mimeType,
              extension: output.extension,
              durationSec: output.durationSec,
            });

            const tokenBundle = mintPrivatePreviewToken({
              assetId: stored.assetId,
              ownerId: params.userId,
              projectId: params.projectId,
              variant,
              audioSeed: output.audioSeed,
              maqam: direction.targetMaqam,
              bpm: direction.targetBpm,
              regionalStyle: direction.targetRegionalStyle,
              reverb: params.production?.reverb ?? 44,
              echo: params.production?.echo ?? 26,
              stereoWidth: params.production?.stereoWidth ?? 78,
              noMusic: params.category === 'no_music',
              vocalId: output.vocalId,
              vocalProfileId: params.vocalProfileId || 'male_deep_powerful',
              performanceType: output.vocalEffectLabel === 'stereo_doubling' ? 'stereo_doubling' : 'solo',
              vocalBalance: params.production?.vocalBalance ?? 80,
            });

            produced = {
              previewId: `prv_${jobId}_${variant}`,
              variant,
              status: 'ready',
              labelAr: direction.labelAr,
              labelEn: direction.labelEn,
              styleDescriptionAr: direction.styleDescriptionAr,
              styleDescriptionEn: direction.styleDescriptionEn,
              durationSec: output.durationSec,
              waveform: output.waveform,
              previewToken: tokenBundle.previewToken,
              previewUrl: tokenBundle.previewUrl,
              expiresAt: tokenBundle.expiresAt,
              assetId: stored.assetId,
              storageProvider: stored.storageBackend,
              mimeType: output.mimeType,
              audioSeed: output.audioSeed,
              providerId: adapter.id,
              providerMode: adapter.mode === 'real_ai' ? 'live' : 'demo',
              engineMode: adapter.mode,
              isTrueSinging: output.isTrueSinging,
              generationMode: output.generationMode,
              vocalEffectLabel: output.vocalEffectLabel,
              lyricsPreservedChars: output.lyricsPreservedChars,
              lyricsTruncated: false,
              bpm: direction.targetBpm,
              maqam: direction.targetMaqam,
              regionalStyle: direction.targetRegionalStyle,
              vocalId: output.vocalId,
              vocalProfileId: params.vocalProfileId || 'male_deep_powerful',
              hasArtistVocal: output.hasArtistVocal,
              estimatedCostUsd: output.estimatedCostUsd,
              generationTimeMs: Date.now() - variantStart,
              retryCount: attempt,
            };

            job.generationMode = output.generationMode;
            job.estimatedCostUsd = Number((job.estimatedCostUsd + output.estimatedCostUsd).toFixed(4));
            job.previewStatuses[variant] = 'ready';
            job.previews.push(produced);
            readyCount++;
            job.updatedAt = new Date().toISOString();
            jobsStore.set(jobId, job);
          } catch (err: unknown) {
            if (err instanceof AudioGenerationError) {
              lastErr = err.message;
              lastErrCode = err.code;
              if (err.code === 'GENERATION_CANCELLED') {
                job.previewStatuses[variant] = 'cancelled';
                break;
              }
              if (!err.retryable || err.code === 'QUOTA_EXCEEDED') {
                attempt++;
                break;
              }
            } else {
              lastErr = err instanceof Error ? err.message : String(err);
              lastErrCode = /429|RESOURCE_EXHAUSTED|QUOTA/i.test(lastErr)
                ? 'QUOTA_EXCEEDED'
                : 'PROVIDER_FAILED';
              if (lastErr === 'GENERATION_CANCELLED') {
                job.previewStatuses[variant] = 'cancelled';
                break;
              }
              if (lastErrCode === 'QUOTA_EXCEEDED') {
                attempt++;
                break;
              }
            }
            attempt++;
          }
        }

        if (!produced && job.previewStatuses[variant] !== 'cancelled') {
          const isQuota = lastErrCode === 'QUOTA_EXCEEDED';
          if (isQuota) quotaExceededCount++;
          const slotStatus: PreviewSlotStatus = isQuota ? 'quota_exceeded' : 'failed';
          const lostCost = adapter.getCapabilities().estimatedCostPerPreviewUsd * 0.25;
          job.failedCostUsd = Number((job.failedCostUsd + lostCost).toFixed(4));
          job.previewStatuses[variant] = slotStatus;

          appendFailedLog({
            id: `err_${crypto.randomBytes(4).toString('hex')}`,
            jobId,
            ownerId: params.userId,
            providerId: adapter.id,
            variant,
            errorCode: lastErrCode,
            error: lastErr || 'فشل توليد هذه المعاينة.',
            estimatedLostCostUsd: lostCost,
            timestamp: new Date().toISOString(),
          });

          job.previews.push({
            previewId: `prv_${jobId}_${variant}`,
            variant,
            status: slotStatus,
            labelAr: direction.labelAr,
            labelEn: direction.labelEn,
            styleDescriptionAr: direction.styleDescriptionAr,
            styleDescriptionEn: direction.styleDescriptionEn,
            durationSec: 0,
            waveform: [],
            previewToken: '',
            previewUrl: '',
            expiresAt: 0,
            assetId: '',
            mimeType: adapter.getCapabilities().outputMimeType,
            audioSeed: '',
            providerId: adapter.id,
            providerMode: adapter.mode === 'real_ai' ? 'live' : 'demo',
            engineMode: adapter.mode,
            isTrueSinging: false,
            generationMode: initialMode,
            vocalEffectLabel: 'none',
            bpm: direction.targetBpm,
            maqam: direction.targetMaqam,
            regionalStyle: direction.targetRegionalStyle,
            vocalProfileId: params.vocalProfileId || 'male_deep_powerful',
            hasArtistVocal: false,
            estimatedCostUsd: 0,
            generationTimeMs: 0,
            errorCode: lastErrCode,
            errorMessage: lastErr || 'تعذر توليد هذه النسخة، يمكنك إعادة المحاولة لها فقط.',
            retryCount: attempt,
          });
          jobsStore.set(jobId, job);
        }
      }

      if (controller.signal.aborted) {
        job.status = 'cancelled';
        job.errorCode = 'GENERATION_CANCELLED';
      } else if (readyCount === 3) {
        job.status = 'ready';
      } else if (readyCount > 0) {
        job.status = 'partial_failure';
        job.errorCode = quotaExceededCount > 0 ? 'QUOTA_EXCEEDED' : 'VOCAL_STEM_MISSING';
        job.errorMessage =
          quotaExceededCount > 0
            ? 'تعذر إكمال بعض المعاينات بسبب تجاوز حصة خدمة الصوت (Quota Exceeded). يمكنك إعادة توليد النسخة المتأثرة فقط.'
            : 'تعذر توليد بعض النسخ — يمكنك إعادة توليد النسخة الفاشلة فقط دون فقدان النسخ الجاهزة.';
      } else if (quotaExceededCount > 0) {
        job.status = 'quota_exceeded';
        job.errorCode = 'QUOTA_EXCEEDED';
        job.errorMessage =
          'تم استنفاد حصة خدمة توليد الصوت (Gemini TTS 429 / Quota Exceeded). لم يتم إصدار معاينات آلية بديلة — يرجى الانتظار ثم إعادة المحاولة.';
      } else {
        job.status = 'failed';
        job.errorCode = job.previews[0]?.errorCode || 'PROVIDER_FAILED';
        job.errorMessage =
          job.previews[0]?.errorMessage || 'تعذر توليد المعاينات الصوتية من المزود حالياً.';
      }

      job.totalDurationMs = Date.now() - startedAt;
      job.updatedAt = new Date().toISOString();
      job.completedAt = new Date().toISOString();
      jobsStore.set(jobId, job);
      return job;
    } finally {
      abortControllers.delete(jobId);
    }
  }

  /**
   * 2. getGenerationStatus()
   * Enforces strict owner or admin verification before returning live job state.
   */
  getGenerationStatus(
    jobId: string,
    requesterUid?: string,
    isAdmin = false
  ): { ok: true; job: Phase2GenerationJob } | { ok: false; status: number; error: string } {
    const job = jobsStore.get(jobId);
    if (!job) {
      return { ok: false, status: 404, error: 'عملية التوليد غير موجودة.' };
    }
    if (!isAdmin && (!requesterUid || job.ownerId !== requesterUid)) {
      return { ok: false, status: 403, error: 'غير مصرح بالاطلاع على حالة توليد مملوكة لمستخدم آخر.' };
    }
    return { ok: true, job };
  }

  /**
   * 3. getPreviewAudio()
   * Verifies signed expiring token + strict asset ownership + SHA-256 integrity from persistent storage.
   */
  async getPreviewAudio(input: {
    token: string;
    requesterUid?: string;
    isAdmin?: boolean;
  }): Promise<
    | {
        ok: true;
        buffer: Buffer;
        mimeType: string;
        fromPrivateStorage: boolean;
        payload: ReturnType<typeof verifyAudioToken>;
      }
    | { ok: false; status: number; error: string }
  > {
    const payload = verifyAudioToken(input.token);
    if (!payload || payload.kind !== 'preview') {
      return { ok: false, status: 403, error: 'رابط المعاينة منتهي الصلاحية أو غير صالح.' };
    }

    const isPublicShowcase = payload.userId === 'public_showcase';
    if (!isPublicShowcase && input.requesterUid && !input.isAdmin && input.requesterUid !== payload.userId) {
      return { ok: false, status: 403, error: 'غير مصرح بالاستماع لمعاينة خاصة لمستخدم آخر.' };
    }

    if (payload.assetId) {
      const readRes = await readPrivateAudioAsset({
        assetId: payload.assetId,
        requesterUid: input.requesterUid || payload.userId,
        isAdmin: input.isAdmin,
      });
      if (readRes.ok) {
        return {
          ok: true,
          buffer: readRes.buffer,
          mimeType: readRes.record.mimeType,
          fromPrivateStorage: true,
          payload,
        };
      }
      // Strict error propagation for 400/403/404/410/500 (never silently substitute corrupted/unauthorized assets!)
      return { ok: false, status: readRes.status, error: readRes.error };
    }

    return { ok: true, buffer: Buffer.alloc(0), mimeType: 'audio/wav', fromPrivateStorage: false, payload };
  }

  /**
   * 4. regeneratePreview()
   * Regenerates ONLY the requested variant (A, B, or C) without disturbing the other two previews.
   */
  async regeneratePreview(input: {
    params: ShaylaGenerationParams & { useApprovedTashkeel?: boolean };
    variant: PreviewVariant;
    jobId?: string;
  }): Promise<Phase2PreviewItem> {
    const adapter = getActiveMusicAdapter();

    // If tied to an existing job, verify ownership!
    if (input.jobId) {
      const existing = jobsStore.get(input.jobId);
      if (existing && existing.ownerId !== input.params.userId) {
        throw new Error('FORBIDDEN_JOB_OWNER: غير مصرح بإعادة توليد معاينة مملوكة لمستخدم آخر.');
      }
    }

    if (!input.params.instrumentalOnly) {
      const voiceCheck = resolveVoiceProfileStrict(
        input.params.vocalProfileId || 'male_deep_powerful',
        adapter.id
      );
      if (!voiceCheck.ok) {
        throw new AudioGenerationError(voiceCheck.code, voiceCheck.error, false);
      }
    }

    const jobId = input.jobId || `regen_${crypto.randomBytes(5).toString('hex')}`;
    const startedAt = Date.now();
    const limits = limitsStore.get();

    const structuredLyrics = await analyzeAndStructureArabicLyrics({
      lyrics: input.params.lyrics,
      dialect: input.params.dialect,
      category: input.params.category,
    });
    const formattedLyrics = formatLyricsForMusicProvider(
      structuredLyrics,
      Boolean(input.params.useApprovedTashkeel),
      adapter.id
    );

    const direction = buildVariantMusicalDirection(input.variant, input.params, structuredLyrics);
    const targetDuration = Math.min(
      limits.maxDurationSec,
      Math.max(18, input.params.production?.durationSec || 24)
    );

    const output = await adapter.generateSinglePreview({
      jobId,
      variant: input.variant,
      params: input.params,
      direction,
      structuredLyrics,
      formattedLyrics,
      durationSec: targetDuration,
    });

    if (!input.params.instrumentalOnly && !output.hasArtistVocal) {
      throw new AudioGenerationError(
        'VOCAL_STEM_MISSING',
        'تعذر توليد المسار الصوتي العربي لهذه النسخة — لم يتم اعتماد معاينة آلية بديلة.',
        true
      );
    }

    const stored = await savePrivateAudioAsset({
      ownerId: input.params.userId,
      projectId: input.params.projectId,
      jobId,
      variant: input.variant,
      providerId: adapter.id,
      kind: 'preview',
      buffer: output.buffer,
      mimeType: output.mimeType,
      extension: output.extension,
      durationSec: output.durationSec,
    });

    const tokenBundle = mintPrivatePreviewToken({
      assetId: stored.assetId,
      ownerId: input.params.userId,
      projectId: input.params.projectId,
      variant: input.variant,
      audioSeed: output.audioSeed,
      maqam: direction.targetMaqam,
      bpm: direction.targetBpm,
      regionalStyle: direction.targetRegionalStyle,
      reverb: input.params.production?.reverb ?? 44,
      echo: input.params.production?.echo ?? 26,
      stereoWidth: input.params.production?.stereoWidth ?? 78,
      noMusic: input.params.category === 'no_music',
      vocalId: output.vocalId,
      vocalProfileId: input.params.vocalProfileId || 'male_deep_powerful',
      performanceType: output.vocalEffectLabel === 'stereo_doubling' ? 'stereo_doubling' : 'solo',
      vocalBalance: input.params.production?.vocalBalance ?? 80,
    });

    const item: Phase2PreviewItem = {
      previewId: `prv_${jobId}_${input.variant}`,
      variant: input.variant,
      status: 'ready',
      labelAr: direction.labelAr,
      labelEn: direction.labelEn,
      styleDescriptionAr: direction.styleDescriptionAr,
      styleDescriptionEn: direction.styleDescriptionEn,
      durationSec: output.durationSec,
      waveform: output.waveform,
      previewToken: tokenBundle.previewToken,
      previewUrl: tokenBundle.previewUrl,
      expiresAt: tokenBundle.expiresAt,
      assetId: stored.assetId,
      storageProvider: stored.storageBackend,
      mimeType: output.mimeType,
      audioSeed: output.audioSeed,
      providerId: adapter.id,
      providerMode: adapter.mode === 'real_ai' ? 'live' : 'demo',
      engineMode: adapter.mode,
      isTrueSinging: output.isTrueSinging,
      generationMode: output.generationMode,
      vocalEffectLabel: output.vocalEffectLabel,
      lyricsPreservedChars: output.lyricsPreservedChars,
      lyricsTruncated: false,
      bpm: direction.targetBpm,
      maqam: direction.targetMaqam,
      regionalStyle: direction.targetRegionalStyle,
      vocalId: output.vocalId,
      vocalProfileId: input.params.vocalProfileId || 'male_deep_powerful',
      hasArtistVocal: output.hasArtistVocal,
      estimatedCostUsd: output.estimatedCostUsd,
      generationTimeMs: Date.now() - startedAt,
      retryCount: 1,
    };

    const existingJob = jobsStore.get(jobId);
    if (existingJob) {
      existingJob.previewStatuses[input.variant] = 'ready';
      const existsIdx = existingJob.previews.findIndex((p) => p.variant === input.variant);
      if (existsIdx >= 0) {
        existingJob.previews[existsIdx] = item;
      } else {
        existingJob.previews.push(item);
      }
      existingJob.estimatedCostUsd = Number(
        (existingJob.estimatedCostUsd + output.estimatedCostUsd).toFixed(4)
      );
      if (existingJob.previews.length === 3 && existingJob.previews.every((p) => p.status === 'ready')) {
        existingJob.status = 'ready';
        existingJob.errorCode = undefined;
        existingJob.errorMessage = undefined;
      } else if (existingJob.previews.some((p) => p.status === 'ready')) {
        existingJob.status = 'partial_failure';
      }
      existingJob.updatedAt = new Date().toISOString();
      jobsStore.set(jobId, existingJob);
    }

    return item;
  }

  /**
   * 5. cancelGeneration()
   */
  async cancelGeneration(
    jobId: string,
    requesterUid?: string,
    isAdmin = false
  ): Promise<{ cancelled: boolean; error?: string }> {
    const job = jobsStore.get(jobId);
    if (!job) return { cancelled: false, error: 'العملية غير موجودة.' };
    if (!isAdmin && (!requesterUid || job.ownerId !== requesterUid)) {
      return { cancelled: false, error: 'غير مصرح بإلغاء عملية مملوكة لمستخدم آخر.' };
    }
    const ctrl = abortControllers.get(jobId);
    if (ctrl) {
      ctrl.abort();
      abortControllers.delete(jobId);
    }
    job.status = 'cancelled';
    job.errorCode = 'GENERATION_CANCELLED';
    job.updatedAt = new Date().toISOString();
    jobsStore.set(jobId, job);
    return { cancelled: true };
  }

  /**
   * 6. getProviderCapabilities()
   */
  getProviderCapabilities(providerId?: string): ProviderCapabilities {
    if (providerId) {
      const adapter = getProviderAdapter(providerId);
      if (adapter) return adapter.getCapabilities();
    }
    return getActiveMusicAdapter().getCapabilities();
  }

  /**
   * Public vs Admin view of providers (hides internal credential readiness from non-admins).
   */
  getProvidersOverview(isAdmin: boolean) {
    const registry = getProviderRegistryState({ includeInternalCredentials: isAdmin });
    const activeCaps = this.getProviderCapabilities();
    const safeCaps = isAdmin
      ? activeCaps
      : (() => {
          const { isConfigured: _redacted, ...rest } = activeCaps;
          return rest;
        })();
    return {
      ...registry,
      activeCapabilities: safeCaps,
      voiceProfiles: STANDARDIZED_VOICE_PROFILES,
      controlAccuracyMatrix: getControlAccuracyMatrix(),
    };
  }

  /**
   * Admin Engine Telemetry, Cost Control & Configuration (Admin-only via RBAC middleware)
   */
  getMusicEngineTelemetry() {
    const allJobs = jobsStore
      .values()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const totalJobs = allJobs.length;
    const completedJobs = allJobs.filter((j) => j.status === 'ready');
    const totalPreviews = allJobs.reduce(
      (sum, j) => sum + j.previews.filter((p) => p.status === 'ready').length,
      0
    );
    const totalCostUsd = allJobs.reduce((sum, j) => sum + j.estimatedCostUsd, 0);
    const failedCostUsd = allJobs.reduce((sum, j) => sum + j.failedCostUsd, 0);
    const avgGenerationMs =
      completedJobs.length > 0
        ? Math.round(
            completedJobs.reduce((sum, j) => sum + j.totalDurationMs, 0) / completedJobs.length
          )
        : 0;

    return {
      registry: getProviderRegistryState({ includeInternalCredentials: true }),
      voiceProfiles: STANDARDIZED_VOICE_PROFILES,
      controlAccuracyMatrix: getControlAccuracyMatrix(),
      limits: { ...limitsStore.get() },
      storage: getPrivateStorageStats(),
      costs: {
        totalCostUsd: Number(totalCostUsd.toFixed(4)),
        costPerRequestUsd: totalJobs > 0 ? Number((totalCostUsd / totalJobs).toFixed(4)) : 0,
        costPerPreviewUsd:
          totalPreviews > 0 ? Number((totalCostUsd / totalPreviews).toFixed(4)) : 0,
        costPerCompletedShaylaUsd:
          completedJobs.length > 0
            ? Number((totalCostUsd / completedJobs.length).toFixed(4))
            : 0,
        failedGenerationCostUsd: Number(failedCostUsd.toFixed(4)),
        avgGenerationMs,
        totalJobs,
        completedJobsCount: completedJobs.length,
        activeJobsCount: getActiveJobCount(),
      },
      recentJobs: allJobs.slice(0, 25),
      failedLogs: (failedLogsStore.get().items || []).slice(0, 25),
    };
  }

  updateAdminConfig(input: {
    activeProviderId?: string;
    toggleProvider?: { providerId: string; enabled: boolean };
    limits?: Partial<MusicEngineLimitsConfig>;
  }): {
    ok: boolean;
    error?: string;
    telemetry: ReturnType<MusicGenerationServiceImpl['getMusicEngineTelemetry']>;
  } {
    if (input.toggleProvider) {
      const res = setProviderEnabled(input.toggleProvider.providerId, input.toggleProvider.enabled);
      if (!res.ok) {
        return { ok: false, error: res.error, telemetry: this.getMusicEngineTelemetry() };
      }
    }
    if (input.activeProviderId) {
      const res = setActiveProviderId(input.activeProviderId);
      if (!res.ok) {
        return { ok: false, error: res.error, telemetry: this.getMusicEngineTelemetry() };
      }
    }
    if (input.limits) {
      const next = { ...limitsStore.get() };
      if (Number.isFinite(Number(input.limits.maxDurationSec))) {
        next.maxDurationSec = Math.max(15, Math.min(180, Number(input.limits.maxDurationSec)));
      }
      if (Number.isFinite(Number(input.limits.maxSimultaneousJobs))) {
        next.maxSimultaneousJobs = Math.max(
          1,
          Math.min(20, Number(input.limits.maxSimultaneousJobs))
        );
      }
      if (Number.isFinite(Number(input.limits.dailyUserQuota))) {
        next.dailyUserQuota = Math.max(1, Math.min(200, Number(input.limits.dailyUserQuota)));
      }
      if (Number.isFinite(Number(input.limits.maxRetriesPerPreview))) {
        next.maxRetriesPerPreview = Math.max(
          0,
          Math.min(3, Number(input.limits.maxRetriesPerPreview))
        );
      }
      if (Number.isFinite(Number(input.limits.audioRetentionHours))) {
        const hrs = Math.max(1, Math.min(720, Number(input.limits.audioRetentionHours)));
        next.audioRetentionHours = hrs;
        setRetentionPolicyHours(hrs);
      }
      limitsStore.set(next);
    }

    return { ok: true, telemetry: this.getMusicEngineTelemetry() };
  }
}

export const musicGenerationService = new MusicGenerationServiceImpl();
