import crypto from 'crypto';
import { ACE_STEP_CATALOG_META, buildAceStepEngineeredPrompt } from './aceStepPromptEngine';
import { AceStepProviderError, aceStepProvider } from './aceStepProvider';
import { musicEngineAudioAssetManager } from './audioAssetManager';
import { normalizePostProcessingOptions } from './audioPostProcessor';
import { generationJobManager } from './generationJobManager';
import { lyriaProvider } from './lyriaProvider';
import { musicProviderRegistry } from './musicProviderRegistry';
import { providerHealthCheck } from './providerHealthCheck';
import {
  AceStepGenerationInput,
  PreviewSlotIndex,
  UnifiedGenerationJob,
  UnifiedJobStatus,
} from './types';

/**
 * SHEELATI AI MUSIC ENGINE — MusicGenerationService
 *
 * Central orchestrator for multi-engine generation across:
 *   - Google Lyria 4 (existing engine, preserved 100% untouched)
 *   - ACE-Step 1.5 (new independent real Arabic singing & music engine)
 *
 * Strictly enforces:
 *   - ZERO automatic fallback to Lyria 4 or another model on failure
 *   - ZERO fake/mock audio when ACE-Step 1.5 is disconnected or fails
 *   - 3 genuinely independent preview tasks (distinct seeds & independent audio files)
 *   - Single-preview regeneration without losing other completed previews
 *   - Listening-only preview URLs (no free final-master downloads)
 */
export class MusicGenerationService {
  async getProvidersSnapshot(options?: { liveHealthCheck?: boolean }) {
    const providers = await musicProviderRegistry.listProviders(options);
    return {
      engineName: 'SHEELATI AI MUSIC ENGINE',
      providers,
      queue: generationJobManager.getQueueSummary(),
      aceStepCatalog: ACE_STEP_CATALOG_META,
      checkedAt: new Date().toISOString(),
    };
  }

  async getAdminStatus() {
    const aceEnabled = musicProviderRegistry.isProviderEnabled('ace_step_1_5');
    const [aceHealth, providers] = await Promise.all([
      providerHealthCheck.checkAceStepHealth(aceEnabled),
      musicProviderRegistry.listProviders({ liveHealthCheck: false }),
    ]);

    const aceStats = musicProviderRegistry.getStats('ace_step_1_5');
    const recentAceJobs = generationJobManager
      .listAllJobs(20)
      .filter((j) => j.providerId === 'ace_step_1_5');

    return {
      engineName: 'SHEELATI AI MUSIC ENGINE',
      aceStep: {
        providerId: 'ace_step_1_5' as const,
        enabled: aceEnabled,
        health: aceHealth,
        stats: aceStats,
        queue: generationJobManager.getQueueSummary(),
        lastJob: recentAceJobs[0] || null,
        recentJobs: recentAceJobs.slice(0, 10),
      },
      lyria4: {
        providerId: 'google_lyria_4' as const,
        health: lyriaProvider.getHealthSnapshot(),
        stats: musicProviderRegistry.getStats('google_lyria_4'),
      },
      providers,
      checkedAt: new Date().toISOString(),
    };
  }

  setAceStepEnabled(enabled: boolean) {
    return musicProviderRegistry.setProviderEnabled('ace_step_1_5', enabled);
  }

  async testAceStepConnection() {
    const enabled = musicProviderRegistry.isProviderEnabled('ace_step_1_5');
    return providerHealthCheck.checkAceStepHealth(enabled);
  }

  /**
   * Submits an ACE-Step 1.5 generation job (3 independent previews by default, or 1 preview for admin live test).
   * Enforces idempotency, strict validation, and honest offline rejection.
   */
  async submitAceStepGeneration(input: {
    ownerId: string;
    payload: AceStepGenerationInput;
    isAdminTest?: boolean;
  }): Promise<
    | { ok: true; job: UnifiedGenerationJob; deduplicated: boolean }
    | { ok: false; status: number; code: string; error: string }
  > {
    // 1. Ensure ACE-Step 1.5 is enabled in Admin console
    if (!musicProviderRegistry.isProviderEnabled('ace_step_1_5')) {
      return {
        ok: false,
        status: 503,
        code: 'ACESTEP_DISABLED',
        error: 'محرك ACE-Step 1.5 موقوف حالياً من لوحة الإدارة. لا يتم التحويل تلقائياً إلى أي محرك آخر.',
      };
    }

    // 2. Ensure ACE-Step 1.5 server URL is configured (honest disconnected state — ZERO fallback)
    const cfg = aceStepProvider.getConfig();
    if (!cfg.configured) {
      return {
        ok: false,
        status: 503,
        code: 'ACESTEP_NOT_CONFIGURED',
        error:
          'محرك ACE-Step 1.5 غير متصل حالياً لأن عنوان خادم GPU (ACESTEP_API_BASE_URL) غير مضبوط في إعدادات الخادم. لن يتم إنتاج صوت وهمي أو التبديل تلقائياً إلى محرك آخر.',
      };
    }

    // 3. Validate lyrics & basic fields
    const cleanLyrics = String(input.payload.lyrics || '').trim();
    if (cleanLyrics.length < 8) {
      return {
        ok: false,
        status: 400,
        code: 'LYRICS_TOO_SHORT',
        error: 'يرجى إدخال كلمات عربية لا تقل عن ٨ أحرف قبل تشغيل محرك ACE-Step 1.5.',
      };
    }
    if (cleanLyrics.length > 5000) {
      return {
        ok: false,
        status: 400,
        code: 'LYRICS_TOO_LONG',
        error: 'الكلمات أطول من الحد الأقصى المسموح (٥٠٠٠ حرف).',
      };
    }

    // 4. Idempotency check (prevents duplicate charges/submissions on double-click or reload)
    const existing = generationJobManager.findExistingByIdempotencyKey(
      input.ownerId,
      input.payload.idempotencyKey
    );
    if (existing) {
      return { ok: true, job: existing, deduplicated: true };
    }

    // 5. Engineer official ACE-Step 1.5 prompt + verbatim Arabic lyrics
    const engineeredPrompt = buildAceStepEngineeredPrompt(input.payload, cfg.modelVersion);
    const postProcessing = normalizePostProcessingOptions(input.payload.postProcessing);
    const previewCount: 1 | 3 = input.payload.previewCount === 1 ? 1 : 3;

    const jobId = generationJobManager.generateJobId();
    const musicRequestId =
      String(input.payload.musicRequestId || '')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 80) || `acereq_${crypto.randomBytes(6).toString('hex')}`;

    const previews = generationJobManager.createInitialPreviews(
      jobId,
      previewCount,
      input.payload.targetSlot
    );
    const nowIso = new Date().toISOString();

    const job: UnifiedGenerationJob = {
      jobId,
      ownerId: input.ownerId,
      userId: input.ownerId,
      musicRequestId,
      providerId: 'ace_step_1_5',
      providerDisplayNameAr: aceStepProvider.displayNameAr,
      modelVersion: cfg.modelVersion,
      status: 'QUEUED',
      title: String(input.payload.title || 'عمل عربي جديد').trim().slice(0, 140),
      lyrics: cleanLyrics,
      style: input.payload.regionalStyle,
      productionType: input.payload.productionType,
      vocalSettings: {
        voiceGender: input.payload.voiceGender,
        vocalPower: input.payload.vocalPower,
        singingStyle: input.payload.singingStyle,
        dialect: String(input.payload.dialect || 'سعودية خليجية').slice(0, 80),
      },
      musicSettings: {
        bpm: engineeredPrompt.bpm,
        maqam: input.payload.maqam,
        energyLevel: input.payload.energyLevel,
        arrangementStyle: input.payload.arrangementStyle,
        instruments: (input.payload.instruments || []).slice(0, 12),
        durationSec: engineeredPrompt.audioDurationSec,
        audioFormat: engineeredPrompt.audioFormat,
      },
      engineeredPrompt,
      postProcessing,
      previews,
      audioUrls: [],
      idempotencyKey: input.payload.idempotencyKey?.trim().slice(0, 120) || undefined,
      isAdminTest: Boolean(input.isAdminTest),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const targetSlots = previews.map((p) => p.slot);
    const enq = generationJobManager.enqueueExecution({
      job,
      targetSlots,
      executor: (queuedJob, slots, signal) => this.executeAceStepSlots(queuedJob.jobId, slots, signal),
    });

    if (!enq.ok) {
      return { ok: false, status: 429, code: 'QUEUE_FULL', error: enq.error };
    }

    const latest = generationJobManager.getJob(jobId) || job;
    return { ok: true, job: latest, deduplicated: false };
  }

  /**
   * Regenerates ONE independent preview slot (1, 2, or 3) on an existing job with a brand new seed,
   * preserving all other completed previews untouched.
   */
  async regenerateSinglePreview(input: {
    jobId: string;
    slot: PreviewSlotIndex;
    requesterUid: string;
    isAdmin?: boolean;
  }): Promise<
    | { ok: true; job: UnifiedGenerationJob }
    | { ok: false; status: number; code: string; error: string }
  > {
    const authRes = generationJobManager.getAuthorizedJob({
      jobId: input.jobId,
      requesterUid: input.requesterUid,
      isAdmin: input.isAdmin,
    });
    if (!authRes.ok) {
      return { ok: false, status: authRes.status, code: 'JOB_ACCESS_ERROR', error: authRes.error };
    }

    const job = authRes.job;
    if (job.providerId !== 'ace_step_1_5') {
      return {
        ok: false,
        status: 400,
        code: 'UNSUPPORTED_PROVIDER',
        error: 'إعادة توليد المعاينة المستقلة مخصصة لمهام محرك ACE-Step 1.5.',
      };
    }

    if (!musicProviderRegistry.isProviderEnabled('ace_step_1_5')) {
      return {
        ok: false,
        status: 503,
        code: 'ACESTEP_DISABLED',
        error: 'محرك ACE-Step 1.5 موقوف حالياً من لوحة الإدارة.',
      };
    }

    const cfg = aceStepProvider.getConfig();
    if (!cfg.configured) {
      return {
        ok: false,
        status: 503,
        code: 'ACESTEP_NOT_CONFIGURED',
        error: 'محرك ACE-Step 1.5 غير متصل حالياً (ACESTEP_API_BASE_URL غير مضبوط).',
      };
    }

    const existingSlot = job.previews.find((p) => p.slot === input.slot);
    if (!existingSlot) {
      return { ok: false, status: 404, code: 'PREVIEW_SLOT_NOT_FOUND', error: 'رقم المعاينة غير موجود.' };
    }

    const freshSeed = generationJobManager.generateDistinctSeed(input.slot);
    const updated = generationJobManager.saveJob({
      ...job,
      status: 'QUEUED',
      errorCode: undefined,
      errorMessage: undefined,
      previews: job.previews.map((p) =>
        p.slot === input.slot
          ? {
              ...p,
              previewId: generationJobManager.generatePreviewId(job.jobId, input.slot),
              status: 'QUEUED' as UnifiedJobStatus,
              seed: freshSeed,
              providerTaskId: undefined,
              providerProgressPercent: undefined,
              assetId: undefined,
              audioUrl: undefined,
              isRealAudioVerified: false,
              errorCode: undefined,
              errorMessage: undefined,
              startedAt: undefined,
              completedAt: undefined,
              generationDurationMs: undefined,
            }
          : p
      ),
    });

    const enq = generationJobManager.enqueueExecution({
      job: updated,
      targetSlots: [input.slot],
      executor: (queuedJob, slots, signal) => this.executeAceStepSlots(queuedJob.jobId, slots, signal),
    });

    if (!enq.ok) {
      return { ok: false, status: 429, code: 'QUEUE_FULL', error: enq.error };
    }

    return { ok: true, job: generationJobManager.getJob(job.jobId) || updated };
  }

  /**
   * Executes ACE-Step 1.5 tasks sequentially per preview slot (1 → 2 → 3) using distinct seeds.
   * Each slot submits an independent real `/release_task` call and verifies a genuine audio file.
   */
  private async executeAceStepSlots(
    jobId: string,
    targetSlots: PreviewSlotIndex[],
    signal: AbortSignal
  ): Promise<void> {
    const startMs = Date.now();
    const initial = generationJobManager.getJob(jobId);
    if (!initial || initial.status === 'CANCELLED') return;

    generationJobManager.saveJob({
      ...initial,
      status: 'SUBMITTED',
      startedAt: initial.startedAt || new Date().toISOString(),
    });

    let lastErrorCode: string | undefined;
    let lastErrorMessage: string | undefined;

    for (const slot of targetSlots) {
      const liveJob = generationJobManager.getJob(jobId);
      if (!liveJob || liveJob.status === 'CANCELLED' || signal.aborted) {
        break;
      }

      const preview = liveJob.previews.find((p) => p.slot === slot);
      if (!preview) continue;

      const slotStartMs = Date.now();
      generationJobManager.updatePreview(jobId, slot, {
        status: 'SUBMITTED',
        startedAt: new Date().toISOString(),
        errorCode: undefined,
        errorMessage: undefined,
      });

      try {
        const audioOut = await aceStepProvider.generateSingleTask({
          prompt: liveJob.engineeredPrompt,
          seed: preview.seed,
          signal,
          callbacks: {
            onSubmitted: (taskId) => {
              generationJobManager.updatePreview(jobId, slot, {
                status: 'SUBMITTED',
                providerTaskId: taskId,
              });
            },
            onProcessing: (progressPercent) => {
              const curr = generationJobManager.getJob(jobId);
              if (curr && curr.status !== 'CANCELLED') {
                generationJobManager.saveJob({
                  ...curr,
                  status: 'PROCESSING',
                  providerProgressPercent: progressPercent,
                });
              }
              generationJobManager.updatePreview(jobId, slot, {
                status: 'PROCESSING',
                providerProgressPercent: progressPercent,
              });
            },
          },
        });

        // Verify real binary audio, apply optional genuine FFmpeg post-processing, and store privately
        const stored = await musicEngineAudioAssetManager.verifyProcessAndStore({
          ownerId: liveJob.ownerId,
          musicRequestId: liveJob.musicRequestId,
          jobId: liveJob.jobId,
          variant: preview.variant,
          providerId: 'ace_step_1_5',
          modelVersion: liveJob.modelVersion,
          rawBuffer: audioOut.buffer,
          expectedFormat: audioOut.extension,
          durationSec: audioOut.durationSec,
          listeningOnly: true,
          postProcessing: liveJob.postProcessing,
        });

        generationJobManager.updatePreview(jobId, slot, {
          status: 'COMPLETED',
          assetId: stored.assetId,
          audioUrl: stored.streamUrl,
          mimeType: stored.mimeType,
          extension: stored.extension,
          byteSize: stored.byteSize,
          durationSec: stored.durationSec,
          sha256: stored.sha256,
          isRealAudioVerified: true,
          listeningOnly: true,
          postProcessingReport: stored.postProcessingReport,
          completedAt: new Date().toISOString(),
          generationDurationMs: Date.now() - slotStartMs,
        });
      } catch (err: unknown) {
        const isCancelled =
          signal.aborted ||
          (err instanceof AceStepProviderError && err.code === 'CANCELLED');

        const errCode =
          err instanceof AceStepProviderError ? err.code : isCancelled ? 'CANCELLED' : 'ACESTEP_ERROR';
        const errMsg =
          err instanceof Error
            ? err.message
            : 'حدث خطأ غير متوقع أثناء الاتصال بمحرك ACE-Step 1.5.';

        lastErrorCode = errCode;
        lastErrorMessage = errMsg;

        generationJobManager.updatePreview(jobId, slot, {
          status: isCancelled ? 'CANCELLED' : 'FAILED',
          isRealAudioVerified: false,
          errorCode: errCode,
          errorMessage: errMsg,
          completedAt: new Date().toISOString(),
          generationDurationMs: Date.now() - slotStartMs,
        });

        // If connection itself failed or cancelled, stop remaining slots immediately instead of hanging
        if (
          isCancelled ||
          errCode === 'ACESTEP_NOT_CONFIGURED' ||
          errCode === 'ACESTEP_CONNECTION_ERROR' ||
          errCode === 'ACESTEP_POLL_NETWORK_ERROR'
        ) {
          for (const remSlot of targetSlots) {
            if (remSlot <= slot) continue;
            generationJobManager.updatePreview(jobId, remSlot, {
              status: isCancelled ? 'CANCELLED' : 'FAILED',
              isRealAudioVerified: false,
              errorCode: errCode,
              errorMessage: errMsg,
              completedAt: new Date().toISOString(),
            });
          }
          break;
        }
      }
    }

    // Finalize overall job status strictly from verified preview results
    const finalSnapshot = generationJobManager.getJob(jobId);
    if (!finalSnapshot) return;

    const totalDurationMs = Date.now() - startMs;
    const completedVerified = finalSnapshot.previews.filter(
      (p) => p.status === 'COMPLETED' && p.isRealAudioVerified && Boolean(p.audioUrl)
    );
    const wasCancelled = finalSnapshot.status === 'CANCELLED' || signal.aborted;

    let finalStatus: UnifiedJobStatus;
    if (wasCancelled) {
      finalStatus = 'CANCELLED';
    } else if (completedVerified.length > 0 && completedVerified.length === finalSnapshot.previews.length) {
      finalStatus = 'COMPLETED';
    } else if (completedVerified.length > 0) {
      // Partial success: still surface verified audio while preserving per-slot error messages
      finalStatus = 'COMPLETED';
    } else {
      finalStatus = 'FAILED';
    }

    generationJobManager.saveJob({
      ...finalSnapshot,
      status: finalStatus,
      completedAt: new Date().toISOString(),
      totalDurationMs,
      errorCode: finalStatus === 'FAILED' ? lastErrorCode || 'ACESTEP_GENERATION_FAILED' : undefined,
      errorMessage:
        finalStatus === 'FAILED'
          ? lastErrorMessage || 'لم يتم استلام أي ملف صوتي حقيقي صالح من محرك ACE-Step 1.5.'
          : undefined,
    });

    musicProviderRegistry.recordJobOutcome({
      providerId: 'ace_step_1_5',
      jobId,
      status: finalStatus,
      durationMs: totalDurationMs,
      errorMessage: lastErrorMessage,
    });
  }
}

export const musicGenerationService = new MusicGenerationService();
