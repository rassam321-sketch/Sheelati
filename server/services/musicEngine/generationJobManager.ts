import crypto from 'crypto';
import { createPersistentMapStore } from '../persistentStore';
import {
  PreviewSlotIndex,
  PreviewVariantChar,
  UnifiedGenerationJob,
  UnifiedJobStatus,
  UnifiedPreviewRecord,
} from './types';

const jobStore = createPersistentMapStore<UnifiedGenerationJob>('sheelati_music_engine_jobs');

const SLOT_TO_VARIANT: Record<PreviewSlotIndex, PreviewVariantChar> = {
  1: 'A',
  2: 'B',
  3: 'C',
};

interface QueuedExecutionItem {
  jobId: string;
  targetSlots: PreviewSlotIndex[];
  executor: (job: UnifiedGenerationJob, targetSlots: PreviewSlotIndex[], signal: AbortSignal) => Promise<void>;
}

/**
 * SHEELATI AI MUSIC ENGINE — GenerationJobManager
 *
 * Manages:
 *  - Persistent job records with 6-state lifecycle (QUEUED, SUBMITTED, PROCESSING, COMPLETED, FAILED, CANCELLED)
 *  - Independent per-preview status (slots 1/2/3 — variants A/B/C)
 *  - Bounded FIFO async Queue (max concurrency = 1 for self-hosted GPU safety, configurable via ACESTEP_MAX_CONCURRENCY)
 *  - Idempotency deduplication preventing duplicate submissions on page reload
 *  - Real AbortController cancellation for both queued and in-flight jobs
 *  - Strict owner/admin RBAC access filtering
 */
export class GenerationJobManager {
  private readonly queue: QueuedExecutionItem[] = [];
  private readonly activeControllers = new Map<string, AbortController>();
  private readonly idempotencyIndex = new Map<string, string>();
  private activeCount = 0;

  private getMaxConcurrency(): number {
    const raw = Number(process.env.ACESTEP_MAX_CONCURRENCY);
    if (Number.isFinite(raw) && raw >= 1 && raw <= 4) {
      return Math.round(raw);
    }
    return 1; // Safe default for single-GPU ACE-Step 1.5 server
  }

  private getMaxQueueDepth(): number {
    return 25;
  }

  generateJobId(): string {
    return `mjob_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  }

  generatePreviewId(jobId: string, slot: PreviewSlotIndex): string {
    return `mprev_${jobId.slice(5, 16)}_s${slot}_${crypto.randomBytes(3).toString('hex')}`;
  }

  generateDistinctSeed(slot: PreviewSlotIndex): number {
    // 31-bit positive integer distinct per preview slot
    const base = crypto.randomInt(100_000, 900_000_000);
    return base + slot * 7919;
  }

  createInitialPreviews(jobId: string, previewCount: 1 | 3, targetSlot?: PreviewSlotIndex): UnifiedPreviewRecord[] {
    const slots: PreviewSlotIndex[] =
      previewCount === 1 ? [targetSlot || 1] : [1, 2, 3];

    return slots.map((slot) => ({
      previewId: this.generatePreviewId(jobId, slot),
      slot,
      variant: SLOT_TO_VARIANT[slot],
      status: 'QUEUED',
      seed: this.generateDistinctSeed(slot),
      isRealAudioVerified: false,
      listeningOnly: true,
    }));
  }

  findExistingByIdempotencyKey(ownerId: string, idempotencyKey?: string): UnifiedGenerationJob | undefined {
    const clean = String(idempotencyKey || '').trim();
    if (!clean) return undefined;
    const compositeKey = `${ownerId}:${clean}`;
    const existingId = this.idempotencyIndex.get(compositeKey);
    if (existingId) {
      const found = jobStore.get(existingId);
      if (found) return found;
    }
    // Also scan persisted jobs for restart-safe deduplication
    const matched = jobStore
      .values()
      .find((j) => j.ownerId === ownerId && j.idempotencyKey === clean);
    if (matched) {
      this.idempotencyIndex.set(compositeKey, matched.jobId);
    }
    return matched;
  }

  saveJob(job: UnifiedGenerationJob): UnifiedGenerationJob {
    const updated: UnifiedGenerationJob = {
      ...job,
      audioUrls: job.previews
        .filter((p) => p.status === 'COMPLETED' && p.isRealAudioVerified && p.audioUrl)
        .map((p) => p.audioUrl as string),
      updatedAt: new Date().toISOString(),
    };
    jobStore.set(updated.jobId, updated);
    if (updated.idempotencyKey) {
      this.idempotencyIndex.set(`${updated.ownerId}:${updated.idempotencyKey}`, updated.jobId);
    }
    return updated;
  }

  getJob(jobId: string): UnifiedGenerationJob | undefined {
    const job = jobStore.get(jobId);
    if (!job) return undefined;
    const queueIdx = this.queue.findIndex((q) => q.jobId === jobId);
    if (queueIdx >= 0) {
      return { ...job, queuePosition: queueIdx + 1 };
    }
    return { ...job, queuePosition: undefined };
  }

  getAuthorizedJob(input: {
    jobId: string;
    requesterUid: string;
    isAdmin?: boolean;
  }): { ok: true; job: UnifiedGenerationJob } | { ok: false; status: number; error: string } {
    const job = this.getJob(input.jobId);
    if (!job) {
      return { ok: false, status: 404, error: 'مهمة التوليد غير موجودة.' };
    }
    if (!input.isAdmin && job.ownerId !== input.requesterUid) {
      return {
        ok: false,
        status: 403,
        error: 'غير مصرح بالوصول إلى مهمة توليد مملوكة لمستخدم آخر.',
      };
    }
    return { ok: true, job };
  }

  listJobsForUser(ownerId: string, limit = 25): UnifiedGenerationJob[] {
    return jobStore
      .values()
      .filter((j) => j.ownerId === ownerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  }

  listAllJobs(limit = 40): UnifiedGenerationJob[] {
    return jobStore
      .values()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  }

  getQueueSummary() {
    return {
      activeCount: this.activeCount,
      queuedCount: this.queue.length,
      maxConcurrency: this.getMaxConcurrency(),
      maxQueueDepth: this.getMaxQueueDepth(),
    };
  }

  updatePreview(
    jobId: string,
    slot: PreviewSlotIndex,
    patch: Partial<UnifiedPreviewRecord>
  ): UnifiedGenerationJob | undefined {
    const job = jobStore.get(jobId);
    if (!job) return undefined;

    const previews = job.previews.map((p) => (p.slot === slot ? { ...p, ...patch } : p));
    return this.saveJob({ ...job, previews });
  }

  enqueueExecution(input: {
    job: UnifiedGenerationJob;
    targetSlots: PreviewSlotIndex[];
    executor: (job: UnifiedGenerationJob, targetSlots: PreviewSlotIndex[], signal: AbortSignal) => Promise<void>;
  }): { ok: true; queuePosition: number } | { ok: false; error: string } {
    if (this.queue.length >= this.getMaxQueueDepth()) {
      return {
        ok: false,
        error: 'قائمة انتظار خادم ACE-Step 1.5 ممتلئة حالياً. يرجى المحاولة بعد قليل.',
      };
    }

    this.saveJob(input.job);
    this.queue.push({
      jobId: input.job.jobId,
      targetSlots: input.targetSlots,
      executor: input.executor,
    });
    const position = this.queue.length;
    this.pumpQueue();
    return { ok: true, queuePosition: position };
  }

  cancelJob(input: {
    jobId: string;
    requesterUid: string;
    isAdmin?: boolean;
  }): { ok: true; job: UnifiedGenerationJob } | { ok: false; status: number; error: string } {
    const authRes = this.getAuthorizedJob(input);
    if (!authRes.ok) return authRes;

    const job = authRes.job;
    if (job.status === 'COMPLETED' || job.status === 'CANCELLED') {
      return { ok: true, job };
    }

    // Remove from pending queue if not started yet
    const qIdx = this.queue.findIndex((q) => q.jobId === job.jobId);
    if (qIdx >= 0) {
      this.queue.splice(qIdx, 1);
    }

    // Abort in-flight HTTP calls if running
    const controller = this.activeControllers.get(job.jobId);
    if (controller) {
      controller.abort();
    }

    const cancelledPreviews = job.previews.map((p) =>
      p.status === 'COMPLETED' && p.isRealAudioVerified
        ? p
        : {
            ...p,
            status: 'CANCELLED' as UnifiedJobStatus,
            errorCode: 'CANCELLED',
            errorMessage: 'تم إلغاء التوليد بناءً على طلب المستخدم.',
          }
    );

    const updated = this.saveJob({
      ...job,
      status: 'CANCELLED',
      previews: cancelledPreviews,
      errorCode: 'CANCELLED',
      errorMessage: 'تم إلغاء المهمة بنجاح.',
      completedAt: new Date().toISOString(),
    });

    return { ok: true, job: updated };
  }

  private pumpQueue() {
    while (this.activeCount < this.getMaxConcurrency() && this.queue.length > 0) {
      const next = this.queue.shift();
      if (!next) break;

      const currentJob = jobStore.get(next.jobId);
      if (!currentJob || currentJob.status === 'CANCELLED') {
        continue;
      }

      this.activeCount++;
      const controller = new AbortController();
      this.activeControllers.set(next.jobId, controller);

      next
        .executor(currentJob, next.targetSlots, controller.signal)
        .catch(() => {
          // Handled inside executor with persisted status
        })
        .finally(() => {
          this.activeControllers.delete(next.jobId);
          this.activeCount = Math.max(0, this.activeCount - 1);
          this.pumpQueue();
        });
    }
  }
}

export const generationJobManager = new GenerationJobManager();
