/**
 * SHEELATI AI MUSIC ENGINE — Canonical Types & Contracts
 * Unified multi-engine architecture supporting:
 *   1. Google Lyria 4 (existing primary engine — untouched)
 *   2. ACE-Step 1.5 (independent open-source MIT Arabic singing & music engine)
 */

export type MusicEngineProviderId = 'google_lyria_4' | 'ace_step_1_5';

export type UnifiedJobStatus =
  | 'QUEUED'
  | 'SUBMITTED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type PreviewSlotIndex = 1 | 2 | 3;
export type PreviewVariantChar = 'A' | 'B' | 'C';

export type AceStepModelVersion =
  | 'acestep-v15-turbo'
  | 'acestep-v15-sft'
  | 'acestep-v15-base';

export type AceStepProductionType =
  | 'shayla'
  | 'song'
  | 'zaffa'
  | 'shayla_praise'
  | 'shayla_national'
  | 'shayla_wedding';

export type AceStepRegionalStyle =
  | 'yanbuawi'
  | 'hijazi'
  | 'najdi'
  | 'janoubi'
  | 'samri'
  | 'ardah'
  | 'khaleeji_modern'
  | 'folk_traditional';

export type AceStepVoiceGender = 'male_licensed' | 'female_licensed';

export type AceStepMaqam =
  | 'Bayati'
  | 'Hijaz'
  | 'Rast'
  | 'Nahawand'
  | 'Kurd'
  | 'Saba'
  | 'Ajam'
  | 'Sika';

export type AceStepEnergyLevel = 'calm' | 'balanced' | 'energetic' | 'high_energy';

export type AceStepVocalPower = 'soft_intimate' | 'medium_clear' | 'strong_resonant' | 'booming_anthemic';

export type AceStepSingingStyle =
  | 'solo_lead'
  | 'lead_with_raddat'
  | 'group_chorus'
  | 'heritage_chant'
  | 'tarab_expressive';

export type AceStepArrangementStyle =
  | 'percussion_daf_only'
  | 'ardah_drums_heritage'
  | 'yanbuawi_simsimiyya_folk'
  | 'samri_traditional'
  | 'khaleeji_modern_full'
  | 'oud_nay_acoustic';

export interface AceStepPostProcessingOptions {
  enabled: boolean;
  normalizeLoudness: boolean;
  trimSilence: boolean;
  vocalMusicBalance: 'balanced' | 'vocal_forward' | 'warm_music';
  enhanceClarity: boolean;
  reduceNoise: boolean;
  exportFormat: 'mp3' | 'wav';
}

export interface AceStepGenerationInput {
  title: string;
  musicRequestId?: string;
  productionType: AceStepProductionType;
  regionalStyle: AceStepRegionalStyle;
  dialect: string;
  voiceGender: AceStepVoiceGender;
  bpm: number;
  maqam: AceStepMaqam;
  energyLevel: AceStepEnergyLevel;
  vocalPower: AceStepVocalPower;
  singingStyle: AceStepSingingStyle;
  arrangementStyle: AceStepArrangementStyle;
  instruments: string[];
  excludedInstruments?: string[];
  lyrics: string;
  durationSec: number;
  audioFormat: 'mp3' | 'wav';
  previewCount: 1 | 3;
  targetSlot?: PreviewSlotIndex;
  postProcessing?: Partial<AceStepPostProcessingOptions>;
  idempotencyKey?: string;
  customNotes?: string;
}

export interface AceStepEngineeredPrompt {
  modelVersion: AceStepModelVersion;
  captionEn: string;
  formattedLyricsAr: string;
  lyricsPreservedVerbatim: boolean;
  bpm: number;
  keyscale: string;
  vocalLanguage: 'ar';
  audioDurationSec: number;
  audioFormat: 'mp3' | 'wav';
  timeSignature: string;
  summaryAr: string;
  guardrailsApplied: string[];
}

export interface AudioPostProcessingReport {
  applied: boolean;
  processor: 'ffmpeg' | 'none';
  operationsApplied: string[];
  operationsSkipped: string[];
  inputFormat: string;
  outputFormat: string;
  inputBytes: number;
  outputBytes: number;
  durationMs: number;
}

export interface UnifiedPreviewRecord {
  previewId: string;
  slot: PreviewSlotIndex;
  variant: PreviewVariantChar;
  status: UnifiedJobStatus;
  seed: number;
  providerTaskId?: string;
  /** Strictly populated ONLY when ACE-Step server actually returns numeric progress. Never fabricated. */
  providerProgressPercent?: number;
  assetId?: string;
  /** Listening-only stream endpoint (inline playback, no free final-master download) */
  audioUrl?: string;
  mimeType?: 'audio/mpeg' | 'audio/wav';
  extension?: 'mp3' | 'wav';
  byteSize?: number;
  durationSec?: number;
  sha256?: string;
  isRealAudioVerified: boolean;
  listeningOnly: true;
  postProcessingReport?: AudioPostProcessingReport;
  startedAt?: string;
  completedAt?: string;
  generationDurationMs?: number;
  errorCode?: string;
  errorMessage?: string;
}

export interface UnifiedGenerationJob {
  jobId: string;
  ownerId: string;
  userId: string;
  musicRequestId: string;
  providerId: MusicEngineProviderId;
  providerDisplayNameAr: string;
  modelVersion: string;
  status: UnifiedJobStatus;
  title: string;
  lyrics: string;
  style: AceStepRegionalStyle | string;
  productionType: AceStepProductionType | string;
  vocalSettings: {
    voiceGender: AceStepVoiceGender;
    vocalPower: AceStepVocalPower;
    singingStyle: AceStepSingingStyle;
    dialect: string;
  };
  musicSettings: {
    bpm: number;
    maqam: AceStepMaqam;
    energyLevel: AceStepEnergyLevel;
    arrangementStyle: AceStepArrangementStyle;
    instruments: string[];
    durationSec: number;
    audioFormat: 'mp3' | 'wav';
  };
  engineeredPrompt: AceStepEngineeredPrompt;
  postProcessing: AceStepPostProcessingOptions;
  previews: UnifiedPreviewRecord[];
  audioUrls: string[];
  /** Populated ONLY if the remote ACE-Step server returns genuine progress info */
  providerProgressPercent?: number;
  queuePosition?: number;
  idempotencyKey?: string;
  isAdminTest?: boolean;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  updatedAt: string;
  totalDurationMs?: number;
  errorCode?: string;
  errorMessage?: string;
}

export interface ProviderGpuMetrics {
  available: boolean;
  deviceName?: string;
  vramUsedMb?: number;
  vramTotalMb?: number;
  utilizationPercent?: number;
  rawInfo?: Record<string, unknown>;
}

export interface ProviderHealthSnapshot {
  providerId: MusicEngineProviderId;
  displayName: string;
  displayNameAr: string;
  modelVersion: string;
  enabled: boolean;
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'disconnected' | 'disabled' | 'locked_paid_gate';
  statusLabelAr: string;
  endpointMasked: string;
  officialRepoUrl: string;
  license: string;
  latencyMs?: number;
  loadedModels?: string[];
  gpuMetrics?: ProviderGpuMetrics;
  estimatedOperatingCostNoteAr: string;
  remediationAr?: string;
  checkedAt: string;
  errorDetail?: string;
}

export interface EngineStatsRecord {
  providerId: MusicEngineProviderId;
  enabled: boolean;
  totalJobs: number;
  successCount: number;
  failureCount: number;
  cancelledCount: number;
  totalGenerationMs: number;
  avgGenerationMs: number;
  lastJobId?: string;
  lastJobStatus?: UnifiedJobStatus;
  lastGenerationAt?: string;
  lastError?: string;
  updatedAt: string;
}

export interface MusicProviderDescriptor {
  providerId: MusicEngineProviderId;
  name: string;
  nameAr: string;
  modelVersion: string;
  enabled: boolean;
  connected: boolean;
  statusLabelAr: string;
  supportsArabicSinging: boolean;
  supportsCustomArabicLyrics: boolean;
  supportsThreeIndependentPreviews: boolean;
  supportsListeningOnlyPreviews: boolean;
  supportsPostProcessing: boolean;
  officialRepoOrDocsUrl: string;
  licenseAr: string;
  endpointMasked: string;
  health: ProviderHealthSnapshot;
  stats: EngineStatsRecord;
}
