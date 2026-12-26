import { getProviderAdapter } from '../../providers/adapters/providerRegistry';
import {
  AudioGenerationError,
  StudioEditOperation,
} from '../../providers/adapters/types';
import { savePrivateAudioAsset } from '../privateAudioStorage';
import { costEstimationService } from './costEstimationService';
import { generationJobService, ProductionJobRecord } from './generationJobService';

export interface StudioEditRequest {
  ownerId: string;
  jobId: string;
  variant: 'A' | 'B' | 'C';
  operation: StudioEditOperation;
  startSec?: number;
  endSec?: number;
  extendDirection?: 'append' | 'prepend';
  targetStem?: 'vocals' | 'drums' | 'oud' | 'strings' | 'bass';
  instructionAr: string;
  instructionEn?: string;
  updatedLyrics?: string;
  preferredFormat?: 'mp3' | 'wav';
}

export interface StudioEditResponse {
  ok: boolean;
  status: 'completed' | 'awaiting_paid_activation' | 'unsupported';
  providerId: string;
  operation: StudioEditOperation;
  estimatedCostUsd: number;
  estimatedCostSar: number;
  messageAr: string;
  audioUrl?: string;
  assetId?: string;
  providerInteractionId?: string;
  job?: ProductionJobRecord;
}

/**
 * 6. AudioEditingService
 * Implements real multi-turn studio editing operations (section inpainting, song extension,
 * instrumental version, stem isolation/swap, lyrics & performance edits) strictly honoring
 * provider capabilities and the paid-approval gate.
 */
export class AudioEditingService {
  async applyStudioEdit(req: StudioEditRequest): Promise<StudioEditResponse> {
    const job = generationJobService.getJobForOwner(req.jobId, req.ownerId);
    if (!job) {
      throw new AudioGenerationError('PROVIDER_FAILED', 'لم يتم العثور على مشروع التوليد المطلوب.', false);
    }

    const adapter = getProviderAdapter(job.providerId) || getProviderAdapter('google_lyria_4')!;
    const estimate = costEstimationService.estimateEditOperation({
      providerId: adapter.id,
      operation: req.operation,
    });

    if (!estimate.supportedByProvider || !adapter.editGeneratedTrack) {
      return {
        ok: false,
        status: 'unsupported',
        providerId: adapter.id,
        operation: req.operation,
        estimatedCostUsd: 0,
        estimatedCostSar: 0,
        messageAr: estimate.noteAr,
      };
    }

    if (!adapter.isConfigured()) {
      return {
        ok: true,
        status: 'awaiting_paid_activation',
        providerId: adapter.id,
        operation: req.operation,
        estimatedCostUsd: estimate.estimatedUsd,
        estimatedCostSar: estimate.estimatedSar,
        messageAr: `أداة التحرير (${req.operation}) عبر ${adapter.name} جاهزة ومضبوطة، لكنها مغلقة حالياً ببوابة الموافقة المدفوعة (لم يتم تنفيذ أي استدعاء مدفوع).`,
        job,
      };
    }

    const concept = job.concepts.find((c) => c.variant === req.variant);
    if (!concept?.providerInteractionId) {
      throw new AudioGenerationError(
        'UNSUPPORTED_OPERATION',
        'يجب وجود جلسة توليد مكتملة على Google Lyria 4 قبل تنفيذ التعديل متعدد الجولات.',
        false
      );
    }

    const edited = await adapter.editGeneratedTrack({
      jobId: job.jobId,
      operation: req.operation,
      previousInteractionId: concept.providerInteractionId,
      startSec: req.startSec,
      endSec: req.endSec,
      extendDirection: req.extendDirection,
      targetStem: req.targetStem,
      instructionAr: req.instructionAr,
      instructionEn: req.instructionEn || req.instructionAr,
      updatedLyrics: req.updatedLyrics,
      preferredFormat: req.preferredFormat,
    });

    const stored = await savePrivateAudioAsset({
      ownerId: req.ownerId,
      projectId: job.projectId,
      jobId: job.jobId,
      variant: req.variant,
      kind: 'master',
      providerId: adapter.id,
      mimeType: edited.mimeType,
      extension: edited.extension,
      durationSec: job.durationSec,
      buffer: edited.buffer,
    });
    const audioUrl = `/api/music/assets/${stored.assetId}`;

    const updatedJob = generationJobService.appendVersion(job.jobId, {
      labelAr: `تعديل استوديوي (${req.operation}) — النسخة ${req.variant}`,
      providerId: adapter.id,
      operation: req.operation,
      canonicalClassification: edited.canonicalClassification,
      isTrueSinging: edited.isTrueSinging,
      providerInteractionId: edited.providerInteractionId,
      assetId: stored.assetId,
      notesAr: req.instructionAr,
    });

    return {
      ok: true,
      status: 'completed',
      providerId: adapter.id,
      operation: req.operation,
      estimatedCostUsd: edited.estimatedCostUsd,
      estimatedCostSar: Number((edited.estimatedCostUsd * 3.75).toFixed(2)),
      messageAr: 'تم تنفيذ التعديل الاستوديوي وحفظ الإصدار الجديد في سجل المشروع.',
      audioUrl,
      assetId: stored.assetId,
      providerInteractionId: edited.providerInteractionId,
      job: updatedJob || job,
    };
  }
}

export const audioEditingService = new AudioEditingService();
