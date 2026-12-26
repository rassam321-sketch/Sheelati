import {
  getPrivateAudioRecord,
  readPrivateAudioAsset,
  savePrivateAudioAsset,
  StoredAudioRecord,
} from '../privateAudioStorage';
import {
  applyOptionalAudioPostProcessing,
  normalizePostProcessingOptions,
  verifyRealAudioBuffer,
} from './audioPostProcessor';
import {
  AceStepPostProcessingOptions,
  AudioPostProcessingReport,
  MusicEngineProviderId,
  PreviewVariantChar,
} from './types';

export interface UnifiedStoredAudioAsset {
  assetId: string;
  ownerId: string;
  musicRequestId: string;
  jobId: string;
  variant: PreviewVariantChar;
  providerId: MusicEngineProviderId;
  modelVersion: string;
  kind: 'preview' | 'master';
  listeningOnly: boolean;
  mimeType: 'audio/mpeg' | 'audio/wav';
  extension: 'mp3' | 'wav';
  byteSize: number;
  sha256: string;
  durationSec: number;
  streamUrl: string;
  postProcessingReport?: AudioPostProcessingReport;
  createdAt: string;
}

/**
 * SHEELATI AI MUSIC ENGINE — Unified AudioAssetManager
 *
 * - Strictly validates binary audio headers before storing any file.
 * - Optionally runs genuine FFmpeg post-processing on real ACE-Step 1.5 audio.
 * - Stores files in owner-isolated private storage with SHA-256 integrity checks.
 * - Enforces listening-only inline streaming for previews (no free final-master downloads).
 */
export class MusicEngineAudioAssetManager {
  async verifyProcessAndStore(input: {
    ownerId: string;
    musicRequestId: string;
    jobId: string;
    variant: PreviewVariantChar;
    providerId: MusicEngineProviderId;
    modelVersion: string;
    rawBuffer: Buffer;
    expectedFormat?: 'mp3' | 'wav';
    durationSec: number;
    listeningOnly?: boolean;
    postProcessing?: Partial<AceStepPostProcessingOptions>;
  }): Promise<UnifiedStoredAudioAsset> {
    const verification = verifyRealAudioBuffer(input.rawBuffer, input.expectedFormat);
    if (!verification.valid || verification.detectedFormat === 'unknown') {
      throw new Error(
        verification.reason || 'الملف الصوتي المستلم من المحرك غير صالح ولا يمكن حفظه كملف صوتي.'
      );
    }

    const postOpts = normalizePostProcessingOptions(input.postProcessing);
    const processed = await applyOptionalAudioPostProcessing({
      buffer: input.rawBuffer,
      inputFormat: verification.detectedFormat,
      options: postOpts,
    });

    const record: StoredAudioRecord = await savePrivateAudioAsset({
      ownerId: input.ownerId,
      projectId: input.musicRequestId,
      jobId: input.jobId,
      variant: input.variant,
      providerId: `${input.providerId}_${input.modelVersion.replace(/[^a-z0-9]/gi, '_')}`,
      kind: 'preview',
      buffer: processed.buffer,
      mimeType: processed.mimeType,
      extension: processed.extension,
      durationSec: input.durationSec,
    });

    return {
      assetId: record.assetId,
      ownerId: record.ownerId,
      musicRequestId: input.musicRequestId,
      jobId: input.jobId,
      variant: input.variant,
      providerId: input.providerId,
      modelVersion: input.modelVersion,
      kind: 'preview',
      listeningOnly: input.listeningOnly !== false,
      mimeType: processed.mimeType,
      extension: processed.extension,
      byteSize: record.byteSize,
      sha256: record.sha256,
      durationSec: record.durationSec,
      streamUrl: `/api/music-engine/assets/${record.assetId}`,
      postProcessingReport: processed.report,
      createdAt: new Date(record.createdAt).toISOString(),
    };
  }

  async readOwnerScopedAudio(input: {
    assetId: string;
    requesterUid: string;
    isAdmin?: boolean;
  }) {
    return readPrivateAudioAsset(input);
  }

  getMetadata(assetId: string) {
    return getPrivateAudioRecord(assetId);
  }
}

export const musicEngineAudioAssetManager = new MusicEngineAudioAssetManager();
