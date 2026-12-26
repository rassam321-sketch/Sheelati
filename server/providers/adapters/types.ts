import { PreviewVariant, ShaylaGenerationParams } from '../types';
import { ParameterCapability, VariantMusicalDirection } from '../../services/gulfStyleEngine';
import { StructuredShaylaLyrics } from '../../services/arabicLyricsEngine';

export type ProviderMode = 'real_ai' | 'hybrid_demo';

export type StudioType = 'shayla' | 'song' | 'zaffa';

/**
 * Explicit generation mode classification:
 * Never mislabels spoken poetry (TTS) or instrumental previews as true melodic singing.
 */
export type GenerationMode =
  | 'instrumental_preview'
  | 'spoken_poetry_with_music'
  | 'rhythmic_spoken_poetry'
  | 'melodic_singing';

/**
 * Canonical 3-way classification required across backend services, UI badges, and automated tests.
 */
export type CanonicalVocalClassification =
  | 'true_melodic_singing'
  | 'spoken_poetry_tts'
  | 'instrumental_only';

export function classifyGenerationMode(
  generationMode: GenerationMode,
  isTrueSinging: boolean,
  hasArtistVocal: boolean
): CanonicalVocalClassification {
  if (generationMode === 'melodic_singing' && isTrueSinging) {
    return 'true_melodic_singing';
  }
  if (!hasArtistVocal || generationMode === 'instrumental_preview') {
    return 'instrumental_only';
  }
  return 'spoken_poetry_tts';
}

export type AudioGenerationErrorCode =
  | 'QUOTA_EXCEEDED'
  | 'VOCAL_STEM_MISSING'
  | 'INSTRUMENTAL_STEM_MISSING'
  | 'VOICE_PROFILE_UNSUPPORTED'
  | 'VOICE_PROFILE_NOT_FOUND'
  | 'GENERATION_CANCELLED'
  | 'PAID_APPROVAL_REQUIRED'
  | 'UNSUPPORTED_OPERATION'
  | 'PROVIDER_FAILED';

export class AudioGenerationError extends Error {
  readonly code: AudioGenerationErrorCode;
  readonly retryable: boolean;

  constructor(code: AudioGenerationErrorCode, message: string, retryable = true) {
    super(message);
    this.name = 'AudioGenerationError';
    this.code = code;
    this.retryable = retryable;
  }
}

export type StudioEditOperation =
  | 'inpaint_section'
  | 'extend_song'
  | 'remove_vocals_instrumental'
  | 'isolate_stem'
  | 'swap_stem'
  | 'edit_lyrics_section'
  | 'change_performance_emotion';

export interface ProviderCapabilities {
  providerId: string;
  name: string;
  mode: ProviderMode;
  priorityTier?: 'primary' | 'fallback_1' | 'fallback_2' | 'isolated_preview';
  isConfigured: boolean;
  requiresPaidApproval: boolean;
  supportsTrueMelodicSinging: boolean;
  supportsArabicVocals: boolean;
  supportsCustomArabicLyrics: boolean;
  supportsGulfDialect: 'direct' | 'prompt_approximated' | 'unsupported';
  supportsSaudiShayla: 'direct' | 'prompt_approximated' | 'unsupported';
  supportsTraditionalPercussion: 'direct' | 'prompt_approximated' | 'unsupported';
  supportsSectionRegeneration?: boolean;
  supportsSongExtension?: boolean;
  supportsStemSeparation?: boolean;
  supportsInstrumentalVersion?: boolean;
  supportsVoiceConsistencyAcrossEdits?: boolean;
  supportedStudios?: StudioType[];
  maxPreviewDurationSec: number;
  maxFullDurationSec: number;
  outputMimeType: 'audio/mpeg' | 'audio/wav';
  outputQualityLabel: string;
  estimatedCostPerPreviewUsd: number;
  estimatedCostPerFullTrackUsd: number;
  estimatedCostPerEditUsd?: number;
  commercialLicensingSummaryAr: string;
  commercialLicensingSummaryEn: string;
  officialDocsUrl: string;
  limitationsAr: string[];
  limitationsEn: string[];
  parameterSupport: ParameterCapability[];
}

export interface AdapterGenerationInput {
  jobId: string;
  variant: PreviewVariant;
  studioType?: StudioType;
  subGenre?: string;
  params: ShaylaGenerationParams;
  direction: VariantMusicalDirection;
  structuredLyrics: StructuredShaylaLyrics;
  formattedLyrics: string;
  durationSec: number;
  preferredFormat?: 'mp3' | 'wav';
  signal?: AbortSignal;
}

export interface AdapterGenerationOutput {
  buffer: Buffer;
  mimeType: 'audio/mpeg' | 'audio/wav';
  extension: 'mp3' | 'wav';
  durationSec: number;
  waveform: number[];
  audioSeed: string;
  providerJobRef: string;
  providerInteractionId?: string;
  estimatedCostUsd: number;
  vocalId?: string;
  hasArtistVocal: boolean;
  isTrueSinging: boolean;
  generationMode: GenerationMode;
  canonicalClassification?: CanonicalVocalClassification;
  vocalEffectLabel: 'none' | 'stereo_doubling';
  lyricsPreservedChars?: number;
  lyricsTruncated?: boolean;
  sungLyricsTranscript?: string;
}

export interface AdapterEditInput {
  jobId: string;
  operation: StudioEditOperation;
  previousInteractionId?: string;
  startSec?: number;
  endSec?: number;
  extendDirection?: 'append' | 'prepend';
  targetStem?: 'vocals' | 'drums' | 'oud' | 'strings' | 'bass';
  instructionAr: string;
  instructionEn: string;
  updatedLyrics?: string;
  preferredFormat?: 'mp3' | 'wav';
  signal?: AbortSignal;
}

export interface AdapterEditOutput {
  buffer: Buffer;
  mimeType: 'audio/mpeg' | 'audio/wav';
  extension: 'mp3' | 'wav';
  providerInteractionId?: string;
  providerJobRef: string;
  estimatedCostUsd: number;
  isTrueSinging: boolean;
  generationMode: GenerationMode;
  canonicalClassification: CanonicalVocalClassification;
  operation: StudioEditOperation;
}

export interface MusicProviderAdapter {
  readonly id: string;
  readonly name: string;
  readonly mode: ProviderMode;
  isConfigured(): boolean;
  getCapabilities(): ProviderCapabilities;
  generateSinglePreview(input: AdapterGenerationInput): Promise<AdapterGenerationOutput>;
  editGeneratedTrack?(input: AdapterEditInput): Promise<AdapterEditOutput>;
  cancelRequest(providerJobRef: string): Promise<boolean>;
}

export interface ProviderComparisonRow {
  providerId: string;
  name: string;
  statusTag:
    | 'recommended_primary'
    | 'recommended_paid'
    | 'commercial_backup'
    | 'active_hybrid_baseline'
    | 'unavailable_for_saas'
    | 'aggregator_only';
  statusLabelAr: string;
  arabicVocalSupport: string;
  gulfDialectSupport: string;
  customArabicLyrics: string;
  saudiShaylaSupport: string;
  traditionalPercussion: string;
  musicalStyleControl: string;
  vocalStyleControl: string;
  sectionRegenerationSupport?: string;
  multiVersionSupport: string;
  outputDuration: string;
  audioQuality: string;
  commercialLicensing: string;
  apiAvailability: string;
  apiPricing: string;
  generationSpeed: string;
  usageRestrictions: string;
  officialDocsUrl: string;
  requiredCredentials: string;
}
