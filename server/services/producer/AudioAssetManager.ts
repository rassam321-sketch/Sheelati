import {
  getPrivateAudioRecord,
  readPrivateAudioAsset,
  savePrivateAudioAsset,
  StoredAudioRecord,
} from '../privateAudioStorage';
import { PreviewVariantLetter } from './types';

export interface ProducerStoredAudioAsset {
  assetId: string;
  ownerId: string;
  musicRequestId: string;
  jobId: string;
  variant: PreviewVariantLetter;
  kind: 'preview' | 'master';
  providerId: string;
  mimeType: 'audio/mpeg' | 'audio/wav';
  extension: 'mp3' | 'wav';
  byteSize: number;
  durationSec: number;
  streamUrl: string;
  createdAt: string;
}

/**
 * AudioAssetManager:
 * Persists genuine Google Lyria output buffers (and clearly flagged dev Mock Test WAVs)
 * privately under owner-scoped storage, tracks file metadata per preview variant (A/B/C),
 * and serves binary audio streams with owner/admin RBAC enforcement.
 * Never returns large base64 WAV data URLs to clients.
 */
export class AudioAssetManager {
  async saveLyriaAudio(input: {
    ownerId: string;
    musicRequestId: string;
    jobId: string;
    modelId: string;
    variant?: PreviewVariantLetter;
    kind?: 'preview' | 'master';
    isMockTest?: boolean;
    buffer: Buffer;
    mimeType: 'audio/mpeg' | 'audio/wav';
    extension: 'mp3' | 'wav';
    durationSec: number;
  }): Promise<ProducerStoredAudioAsset> {
    const variant: PreviewVariantLetter = input.variant || 'A';
    const kind: 'preview' | 'master' = input.kind || 'preview';
    const providerTag = input.isMockTest
      ? `mock_qa_${input.modelId.replace(/[^a-z0-9]/gi, '_')}`
      : `google_${input.modelId.replace(/[^a-z0-9]/gi, '_')}`;

    const record: StoredAudioRecord = await savePrivateAudioAsset({
      ownerId: input.ownerId,
      projectId: input.musicRequestId,
      jobId: input.jobId,
      variant,
      providerId: providerTag,
      kind,
      buffer: input.buffer,
      mimeType: input.mimeType,
      extension: input.extension,
      durationSec: input.durationSec,
    });

    return {
      assetId: record.assetId,
      ownerId: record.ownerId,
      musicRequestId: input.musicRequestId,
      jobId: input.jobId,
      variant,
      kind,
      providerId: record.providerId,
      mimeType: input.mimeType,
      extension: input.extension,
      byteSize: record.byteSize,
      durationSec: record.durationSec,
      streamUrl: `/api/producer/assets/${record.assetId}`,
      createdAt: new Date(record.createdAt).toISOString(),
    };
  }

  async readLyriaAudio(input: {
    assetId: string;
    requesterUid: string;
    isAdmin?: boolean;
  }) {
    return readPrivateAudioAsset(input);
  }

  getAssetMetadata(assetId: string) {
    return getPrivateAudioRecord(assetId);
  }
}

export const audioAssetManager = new AudioAssetManager();
