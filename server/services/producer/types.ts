export type ProducerStage =
  | 'work_type'
  | 'lyrics'
  | 'musical_style'
  | 'rhythm_energy'
  | 'vocal_performance'
  | 'arrangement'
  | 'extra_details'
  | 'review'
  | 'generating'
  | 'completed';

export type ProductionPhaseStatus =
  | 'ready'
  | 'sending_request'
  | 'generating_music'
  | 'preparing_audio'
  | 'completed'
  | 'failed';

export type PreviewSlotNumber = 1 | 2 | 3;
export type PreviewVariantLetter = 'A' | 'B' | 'C';

export type WorkTypeId =
  | 'shayla'
  | 'song'
  | 'zaffa'
  | 'ardah_janoubiya'
  | 'ardah_najdiya'
  | 'samri'
  | 'shayla_energetic'
  | 'shayla_praise'
  | 'shayla_national'
  | 'song_romantic'
  | 'folk_other';

export type MusicalStyleId =
  | 'najdi_authentic'
  | 'hijazi'
  | 'janoubi_asiri'
  | 'yemeni'
  | 'khaleeji_modern'
  | 'samri'
  | 'ardah_janoubiya'
  | 'ardah_najdiya'
  | 'folk_traditional'
  | 'heritage_modern_fusion';

export type RhythmEnergyId =
  | 'calm_romantic'
  | 'medium_balanced'
  | 'energetic'
  | 'high_energy'
  | 'luxurious_majestic'
  | 'fast_rhythmic';

export type VocalCharacterId =
  | 'male_booming'
  | 'male_warm'
  | 'male_folk_strong'
  | 'female_expressive';

export type VocalDeliveryId =
  | 'solo_lead'
  | 'group_chorus'
  | 'lead_with_raddat'
  | 'traditional_folk_chant';

export type ArrangementId =
  | 'drums_daf_only'
  | 'ardah_traditional_drums'
  | 'samri_percussion'
  | 'full_folk_band'
  | 'khaleeji_modern_full'
  | 'conservative_heritage';

export type LyricsMode = 'ready' | 'ai_write' | 'enhance';
export type LyricsStatus = 'missing' | 'draft_awaiting_approval' | 'approved';

export type LyriaModelId = 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';

export type RevisionActionId =
  | 'more_energy'
  | 'stronger_voice'
  | 'faster_tempo'
  | 'slower_tempo'
  | 'lighter_arrangement'
  | 'clearer_vocals'
  | 'change_musical_style'
  | 'regenerate'
  | 'change_voice'
  | 'stronger_drums'
  | 'edit_chorus'
  | 'change_intro'
  | 'change_outro';

export interface LyricsBrief {
  topic?: string;
  occasion?: string;
  dialect?: string;
  rhyme?: string;
  emotion?: string;
  customNames?: string;
}

export interface PronunciationRule {
  id: string;
  word: string;
  phoneticHint: string;
  noteAr?: string;
}

export interface ProducerSpec {
  title: string;
  workType?: WorkTypeId;
  musicalStyle?: MusicalStyleId;
  dialect?: string;
  rhythmEnergy?: RhythmEnergyId;
  bpmTarget?: number;
  vocalCharacter?: VocalCharacterId;
  vocalDelivery?: VocalDeliveryId;
  arrangement?: ArrangementId;
  includedInstruments: string[];
  excludedInstruments: string[];
  pronunciationRules?: PronunciationRule[];
  lyricsMode?: LyricsMode;
  lyricsStatus: LyricsStatus;
  rawLyrics: string;
  approvedLyrics: string;
  lyricsBrief?: LyricsBrief;
  durationSec: number;
  introStyle: string;
  chorusEmphasis: string;
  raddatEnabled: boolean;
  outroStyle: string;
  vocalClarity: 'standard' | 'high' | 'studio_front';
  referenceAudioNote?: string;
  preferredFormat: 'mp3' | 'wav';
  extraNotes?: string;
  skippedStages: ProducerStage[];
}

export interface QuickChoiceChip {
  id: string;
  labelAr: string;
  value: string;
  field:
    | 'workType'
    | 'lyricsMode'
    | 'musicalStyle'
    | 'rhythmEnergy'
    | 'vocalCharacter'
    | 'vocalDelivery'
    | 'arrangement'
    | 'durationSec'
    | 'action';
  hintAr?: string;
}

export interface ProducerChatMessage {
  id: string;
  role: 'producer' | 'user';
  text: string;
  timestamp: string;
  stage?: ProducerStage;
  inferredFields?: string[];
  chips?: QuickChoiceChip[];
}

export interface Prompt13Sections {
  musicGenre: string;
  regionalMusicalIdentity: string;
  vocalCharacteristics: string;
  arabicDialectAndPronunciation: string;
  rhythmAndTempo: string;
  instrumentation: string;
  musicalArrangement: string;
  songStructure: string;
  energyAndEmotion: string;
  vocalDelivery: string;
  productionQuality: string;
  exactLyrics: string;
  negativeInstructions: string;
}

export interface ComposedPrompt13 {
  versionId: string;
  versionNumber: number;
  targetModel: LyriaModelId;
  sections: Prompt13Sections;
  fullPromptEn: string;
  summaryAr: string;
  negativeRulesList: string[];
  lyricsPreservedVerbatim: boolean;
  composedBy: 'gemini_enriched' | 'deterministic_gulf_composer';
  reasonAr: string;
  createdAt: string;
}

export interface LyriaModelCapability {
  modelId: LyriaModelId;
  displayName: string;
  priority: 'primary' | 'fallback' | 'clip';
  maxDurationSec: number;
  minDurationSec: number;
  supportsArabicVocals: boolean;
  supportsCustomLyrics: boolean;
  supportsMultiTurnEditing: boolean;
  supportsPartialSectionInpaint: boolean;
  supportsOutpaintingExtend: boolean;
  supportsSingleStemEdit: boolean;
  supportsInstrumentalReferenceAudio: boolean;
  supportsVocalReferenceAudio: boolean;
  supportsImageInput: boolean;
  outputFormats: Array<'audio/mpeg' | 'audio/wav'>;
  estimatedCostPerCallUsd: number;
  notesAr: string[];
}

export type JobLifecycleStatus =
  | 'awaiting_lyria_activation'
  | 'pending'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed';

export interface StateTransitionEntry {
  status: JobLifecycleStatus;
  phaseStatus: ProductionPhaseStatus;
  labelAr: string;
  timestamp: string;
}

export interface ProducerEngineSettings {
  mockModeEnabled: boolean;
  paidLyria4Enabled: boolean;
  activeProviderMode: 'mock_qa_sandbox' | 'lyria_paid_live' | 'safe_standby';
  updatedAt: string;
  updatedBy: string;
}

export interface OneTimeTestGuardState {
  enforced: boolean;
  status: 'locked' | 'armed' | 'consumed';
  armed: boolean;
  maxCalls: number;
  callsUsed: number;
  remainingCalls: number;
  totalPaidCallsAllTime: number;
  targetModel: LyriaModelId;
  armedBy?: string;
  armedAt?: string;
  lastConsumedJobId?: string;
  lastConsumedAt?: string;
  lastConsumedModel?: LyriaModelId;
  reasonAr?: string;
}

export interface LyriaRetryPolicy {
  autoRetryPaidCalls: false;
  autoFallbackPaidModel: false;
  maxUpstreamAttemptsPerRequest: 1;
  idempotencyProtectionEnabled: true;
  policySummaryAr: string;
}

export interface LyriaPreflightReport {
  zeroSpendConfirmed: true;
  checkedAt: string;
  confirmedModelId: LyriaModelId;
  confirmedModelDisplayName: string;
  apiVersion: 'v1beta';
  endpointUrl: string;
  sdkMethod: string;
  officialDocsUrls: {
    musicGenerationGuide: string;
    lyria4ModelReference: string;
    geminiApiPricing: string;
  };
  apiKeyConfigured: boolean;
  paidGateEnvVar: 'LYRIA_4_PAID_ENABLED';
  paidGateEnabled: boolean;
  catalogProbe: {
    executed: boolean;
    zeroCostReadOnly: true;
    lyria4HttpStatus: number | null;
    lyria4VisibleInCatalog: boolean;
    lyria35HttpStatus: number | null;
    lyria35VisibleInCatalog: boolean;
    listedLyriaModels: string[];
    billingTierVerifiedWithoutSpend: false;
    probeNoteAr: string;
  };
  arabicLyricsAndVocals: {
    customUserLyricsAcceptedInPrompt: true;
    producesVocalsNotInstrumentalOnly: true;
    officiallyListedCoreLanguages: string[];
    arabicDocumentationStatusAr: string;
    empiricallyVerifiedOnProjectKey: false;
  };
  expectedPricing: {
    lyria4PerRequestUsd: number;
    lyria35PerRequestUsd: number;
    lyria3ClipPerRequestUsd: number;
    billingUnitAr: string;
    pricingNoteAr: string;
  };
  callControl: {
    oneTimeTest: OneTimeTestGuardState;
    retryPolicy: LyriaRetryPolicy;
  };
  readyForFirstRealProduction: boolean;
  blockersAr: string[];
  nextStepAr: string;
}

export interface LyriaProviderCapabilitiesSnapshot {
  providerId: 'google_lyria';
  activeModel: LyriaModelId;
  fallbackModel: LyriaModelId;
  paidGateEnabled: boolean;
  geminiKeyConfigured: boolean;
  liveExecutionReady: boolean;
  mockTestModeAllowed: boolean;
  mockModeEnabled: boolean;
  engineSettings: ProducerEngineSettings;
  oneTimeTest: OneTimeTestGuardState;
  retryPolicy: LyriaRetryPolicy;
  activationNoticeAr: string;
  models: LyriaModelCapability[];
  checkedAt: string;
}

export interface ProducerGenerationJob {
  jobId: string;
  musicRequestId: string;
  promptVersionId: string;
  promptVersionNumber: number;
  ownerId: string;
  providerId: 'google_lyria' | 'mock_lyria_qa_harness';
  modelId: LyriaModelId;
  status: JobLifecycleStatus;
  phaseStatus: ProductionPhaseStatus;
  phaseLabelAr: string;
  stateHistory: StateTransitionEntry[];
  previewSlot: PreviewSlotNumber;
  previewId?: string;
  idempotencyKey?: string;
  isMockTest: boolean;
  countsTowardRealQuota: boolean;
  providerFallbackUsed?: boolean;
  canManualRetry?: boolean;
  userApproved: boolean;
  paidGateEnabled: boolean;
  estimatedCostUsd: number;
  actualCostUsd: number;
  retriesAttempted: number;
  statusMessageAr: string;
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProducerGenerationResult {
  resultId: string;
  jobId: string;
  previewId?: string;
  previewSlot: PreviewSlotNumber;
  musicRequestId: string;
  promptVersionId: string;
  promptVersionNumber: number;
  ownerId: string;
  modelId: LyriaModelId;
  status: 'awaiting_lyria_activation' | 'ready' | 'failed';
  providerInteractionId?: string;
  sungLyricsTranscript?: string;
  audioAssetId?: string;
  audioStreamUrl?: string;
  mockTestFileName?: string;
  mimeType?: 'audio/mpeg' | 'audio/wav';
  durationSec?: number;
  byteSize?: number;
  isTrueLyriaAudio: boolean;
  isMockTest: boolean;
  countsTowardRealQuota: boolean;
  providerFallbackUsed?: boolean;
  explanationAr: string;
  createdAt: string;
}

export interface ProducerPreviewRecord {
  previewId: string;
  musicRequestId: string;
  ownerId: string;
  jobId: string;
  promptVersionId: string;
  promptVersionNumber: number;
  slotNumber: PreviewSlotNumber;
  variant: PreviewVariantLetter;
  title: string;
  musicalStyle?: MusicalStyleId;
  dialect?: string;
  providerModel: LyriaModelId;
  displayProviderLabelAr: string;
  generationStatus: 'awaiting_lyria_activation' | 'pending' | 'processing' | 'ready' | 'failed';
  lifecycleStatus: JobLifecycleStatus;
  phaseStatus: ProductionPhaseStatus;
  stateHistory: StateTransitionEntry[];
  audioAssetId?: string;
  audioUrl?: string;
  mockTestFileName?: string;
  mimeType?: 'audio/mpeg' | 'audio/wav';
  durationSec?: number;
  byteSize?: number;
  isTrueLyriaAudio: boolean;
  isMockTest: boolean;
  countsTowardRealQuota: boolean;
  providerInteractionId?: string;
  sungLyricsTranscript?: string;
  rating?: number;
  isSelected: boolean;
  explanationAr: string;
  createdAt: string;
  updatedAt: string;
}

export interface PreparedRevisionPlan {
  actionId: RevisionActionId;
  actionLabelAr: string;
  executionMode: 'lyria4_multi_turn_edit' | 'full_regeneration_new_prompt';
  supportsPartialEditOnActiveModel: boolean;
  capabilityExplanationAr: string;
  editInstructionEn?: string;
  updatedSpec: ProducerSpec;
  composedPrompt: ComposedPrompt13;
  requiresUserConfirmation: true;
}

export interface RevisionPlanResult {
  actionId: RevisionActionId;
  actionLabelAr: string;
  executionMode: 'lyria4_multi_turn_edit' | 'full_regeneration_new_prompt';
  supportsPartialEditOnActiveModel: boolean;
  capabilityExplanationAr: string;
  editInstructionEn?: string;
  updatedSpec: ProducerSpec;
  composedPrompt: ComposedPrompt13;
  job: ProducerGenerationJob;
  result: ProducerGenerationResult;
  preview: ProducerPreviewRecord;
}
