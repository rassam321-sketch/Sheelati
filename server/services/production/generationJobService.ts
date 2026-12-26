import crypto from 'crypto';
import {
  CanonicalVocalClassification,
  GenerationMode,
  StudioEditOperation,
  StudioType,
} from '../../providers/adapters/types';
import { createPersistentMapStore } from '../persistentStore';

export type ProductionJobStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'partial_failed'
  | 'failed'
  | 'cancelled'
  | 'awaiting_paid_activation';

export interface ProductionConceptRecord {
  variant: 'A' | 'B' | 'C';
  conceptTitleAr: string;
  conceptTitleEn: string;
  melodyDirectionAr: string;
  performanceDirectionAr: string;
  arrangementDirectionAr: string;
  targetBpm: number;
  targetMaqam: string;
  providerPromptEn: string;
  status: 'pending' | 'processing' | 'ready' | 'failed' | 'awaiting_paid_activation';
  isTrueSinging: boolean;
  generationMode: GenerationMode;
  canonicalClassification: CanonicalVocalClassification;
  providerInteractionId?: string;
  audioUrl?: string;
  assetId?: string;
  durationSec?: number;
  estimatedCostUsd: number;
  errorMessage?: string;
}

export interface ProjectVersionEntry {
  versionId: string;
  labelAr: string;
  createdAt: string;
  providerId: string;
  operation: 'initial_generation' | StudioEditOperation;
  canonicalClassification: CanonicalVocalClassification;
  isTrueSinging: boolean;
  providerInteractionId?: string;
  assetId?: string;
  notesAr: string;
}

export interface ProductionJobRecord {
  jobId: string;
  ownerId: string;
  projectId: string;
  studioType: StudioType;
  subGenre: string;
  title: string;
  providerId: string;
  providerName: string;
  requestedMode: 'true_melodic_singing' | 'instrumental_only';
  actualClassification: CanonicalVocalClassification;
  isTrueSinging: boolean;
  voiceProfileId: string;
  dialect: string;
  maqam: string;
  bpm: number;
  durationSec: number;
  lyricsSnapshot: string;
  status: ProductionJobStatus;
  concepts: ProductionConceptRecord[];
  selectedVariant?: 'A' | 'B' | 'C';
  versions: ProjectVersionEntry[];
  estimatedCostUsd: number;
  actualCostUsd: number;
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

const productionJobsStore = createPersistentMapStore<ProductionJobRecord>('vocal_production_jobs');

/**
 * 8. GenerationJobService
 * Tracks full lifecycle of Vocal Production Jobs, cancellation signals, retries,
 * error transparency, and complete version history per project & user.
 */
export class GenerationJobService {
  private activeAbortControllers = new Map<string, AbortController>();

  createJob(input: Omit<ProductionJobRecord, 'jobId' | 'createdAt' | 'updatedAt'>): ProductionJobRecord {
    const now = new Date().toISOString();
    const job: ProductionJobRecord = {
      ...input,
      jobId: `vjob_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      createdAt: now,
      updatedAt: now,
    };
    productionJobsStore.set(job.jobId, job);
    return job;
  }

  updateJob(jobId: string, patch: Partial<ProductionJobRecord>): ProductionJobRecord | null {
    const existing = productionJobsStore.get(jobId);
    if (!existing) return null;
    const updated: ProductionJobRecord = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    productionJobsStore.set(jobId, updated);
    return updated;
  }

  appendVersion(jobId: string, entry: Omit<ProjectVersionEntry, 'versionId' | 'createdAt'>): ProductionJobRecord | null {
    const existing = productionJobsStore.get(jobId);
    if (!existing) return null;
    const version: ProjectVersionEntry = {
      ...entry,
      versionId: `ver_${existing.versions.length + 1}_${crypto.randomBytes(3).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    return this.updateJob(jobId, {
      versions: [...existing.versions, version],
    });
  }

  getJob(jobId: string): ProductionJobRecord | null {
    return productionJobsStore.get(jobId) || null;
  }

  getJobForOwner(jobId: string, ownerId: string, isAdmin = false): ProductionJobRecord | null {
    const job = this.getJob(jobId);
    if (!job) return null;
    if (!isAdmin && job.ownerId !== ownerId) return null;
    return job;
  }

  listJobsForOwner(ownerId: string, limit = 25): ProductionJobRecord[] {
    return productionJobsStore
      .values()
      .filter((j) => j.ownerId === ownerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  listAllJobs(limit = 50): ProductionJobRecord[] {
    return productionJobsStore
      .values()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  registerAbortController(jobId: string): AbortController {
    const ctrl = new AbortController();
    this.activeAbortControllers.set(jobId, ctrl);
    return ctrl;
  }

  clearAbortController(jobId: string): void {
    this.activeAbortControllers.delete(jobId);
  }

  cancelJob(jobId: string, ownerId: string, isAdmin = false): { ok: boolean; error?: string } {
    const job = this.getJobForOwner(jobId, ownerId, isAdmin);
    if (!job) {
      return { ok: false, error: 'لم يتم العثور على مهمة الإنتاج المطلوبة.' };
    }
    const ctrl = this.activeAbortControllers.get(jobId);
    if (ctrl) {
      ctrl.abort();
      this.activeAbortControllers.delete(jobId);
    }
    this.updateJob(jobId, {
      status: 'cancelled',
      errorMessage: 'تم إلغاء المهمة بناءً على طلب المستخدم.',
    });
    return { ok: true };
  }
}

export const generationJobService = new GenerationJobService();
