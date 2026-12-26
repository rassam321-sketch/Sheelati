import { auth } from '../../lib/firebase';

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

export interface PronunciationRuleClient {
  id: string;
  word: string;
  phoneticHint: string;
  noteAr?: string;
}

export interface InstrumentalReferenceAudioClient {
  fileName: string;
  mimeType: 'audio/mpeg' | 'audio/wav';
  byteSize: number;
  base64: string;
  referenceMode: 'style_reference' | 'timeline_locked';
  confirmedInstrumentalOnly: boolean;
}

export type Lyria4StudioEditOperationClient =
  | 'inpaint_section'
  | 'extend_song'
  | 'stem_edit'
  | 'edit_lyrics_section';

export type Lyria4StemActionClient = 'isolate' | 'remove' | 'add' | 'swap';

export type Lyria4StemTargetClient =
  | 'vocals'
  | 'drums'
  | 'oud'
  | 'strings'
  | 'chorus'
  | 'bass';

export interface Lyria4StudioEditPayloadClient {
  previousInteractionId: string;
  operation: Lyria4StudioEditOperationClient;
  startSec?: number;
  endSec?: number;
  extendDirection?: 'append' | 'prepend';
  stemAction?: Lyria4StemActionClient;
  targetStem?: Lyria4StemTargetClient;
  instructionAr?: string;
  updatedLyrics?: string;
  previewSlot: PreviewSlotNumber;
}

export interface ProducerSpecClient {
  title: string;
  workType?: string;
  musicalStyle?: string;
  dialect?: string;
  rhythmEnergy?: string;
  bpmTarget?: number;
  vocalCharacter?: string;
  vocalDelivery?: string;
  arrangement?: string;
  includedInstruments: string[];
  excludedInstruments: string[];
  pronunciationRules?: PronunciationRuleClient[];
  lyricsMode?: 'ready' | 'ai_write' | 'enhance';
  lyricsStatus: 'missing' | 'draft_awaiting_approval' | 'approved';
  rawLyrics: string;
  approvedLyrics: string;
  lyricsBrief?: {
    topic?: string;
    occasion?: string;
    dialect?: string;
    rhyme?: string;
    emotion?: string;
    customNames?: string;
  };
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

export interface QuickChoiceChipClient {
  id: string;
  labelAr: string;
  value: string;
  field: string;
  hintAr?: string;
}

export interface ChatMessageClient {
  id: string;
  role: 'producer' | 'user';
  text: string;
  timestamp: string;
  stage?: ProducerStage;
  inferredFields?: string[];
  chips?: QuickChoiceChipClient[];
}

export interface ComposedPrompt13Client {
  versionId: string;
  versionNumber: number;
  targetModel: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
  sections: {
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
  };
  fullPromptEn: string;
  summaryAr: string;
  negativeRulesList: string[];
  lyricsPreservedVerbatim: boolean;
  composedBy: 'gemini_enriched' | 'deterministic_gulf_composer';
  reasonAr: string;
  createdAt: string;
}

export type JobLifecycleStatus =
  | 'awaiting_lyria_activation'
  | 'pending'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed';

export interface StateTransitionEntryClient {
  status: JobLifecycleStatus;
  phaseStatus: ProductionPhaseStatus;
  labelAr: string;
  timestamp: string;
}

export interface ProducerEngineSettingsClient {
  mockModeEnabled: boolean;
  paidLyria4Enabled: boolean;
  activeProviderMode: 'mock_qa_sandbox' | 'lyria_paid_live' | 'safe_standby';
  updatedAt: string;
  updatedBy: string;
}

export interface ProducerJobClient {
  jobId: string;
  musicRequestId: string;
  promptVersionId: string;
  promptVersionNumber?: number;
  ownerId: string;
  providerId: 'google_lyria' | 'mock_lyria_qa_harness';
  modelId: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
  status: JobLifecycleStatus;
  phaseStatus: ProductionPhaseStatus;
  phaseLabelAr: string;
  stateHistory?: StateTransitionEntryClient[];
  previewSlot: PreviewSlotNumber;
  previewId?: string;
  idempotencyKey?: string;
  isMockTest: boolean;
  countsTowardRealQuota?: boolean;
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

export interface ProducerResultClient {
  resultId: string;
  jobId: string;
  previewId?: string;
  previewSlot: PreviewSlotNumber;
  musicRequestId: string;
  promptVersionId: string;
  promptVersionNumber?: number;
  ownerId: string;
  modelId: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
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
  countsTowardRealQuota?: boolean;
  providerFallbackUsed?: boolean;
  explanationAr: string;
  createdAt: string;
}

export interface ProducerPreviewClient {
  previewId: string;
  musicRequestId: string;
  ownerId: string;
  jobId: string;
  promptVersionId: string;
  promptVersionNumber: number;
  slotNumber: PreviewSlotNumber;
  variant: PreviewVariantLetter;
  title: string;
  musicalStyle?: string;
  dialect?: string;
  providerModel: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
  displayProviderLabelAr?: string;
  generationStatus: 'awaiting_lyria_activation' | 'pending' | 'processing' | 'ready' | 'failed';
  lifecycleStatus?: JobLifecycleStatus;
  phaseStatus: ProductionPhaseStatus;
  stateHistory?: StateTransitionEntryClient[];
  audioAssetId?: string;
  audioUrl?: string;
  mockTestFileName?: string;
  mimeType?: 'audio/mpeg' | 'audio/wav';
  durationSec?: number;
  byteSize?: number;
  isTrueLyriaAudio: boolean;
  isMockTest: boolean;
  countsTowardRealQuota?: boolean;
  providerInteractionId?: string;
  sungLyricsTranscript?: string;
  rating?: number;
  isSelected: boolean;
  explanationAr: string;
  createdAt: string;
  updatedAt: string;
}

export interface PreparedRevisionPlanClient {
  actionId: RevisionActionId;
  actionLabelAr: string;
  executionMode: 'lyria4_multi_turn_edit' | 'full_regeneration_new_prompt';
  supportsPartialEditOnActiveModel: boolean;
  capabilityExplanationAr: string;
  editInstructionEn?: string;
  updatedSpec: ProducerSpecClient;
  composedPrompt: ComposedPrompt13Client;
  requiresUserConfirmation: true;
  customNoteAr?: string;
  targetMusicalStyle?: string;
}

export interface ProducerCatalogClient {
  workTypes: Array<{ id: string; labelAr: string; hintAr: string }>;
  musicalStyles: Array<{ id: string; labelAr: string; hintAr: string }>;
  rhythmEnergies: Array<{ id: string; labelAr: string; hintAr: string; bpmDefault: number }>;
  vocalCharacters: Array<{ id: string; labelAr: string; hintAr: string }>;
  vocalDeliveries: Array<{ id: string; labelAr: string; hintAr: string }>;
  arrangements: Array<{ id: string; labelAr: string; hintAr: string }>;
  revisionActions: Array<{
    id: RevisionActionId;
    labelAr: string;
    shortHintAr: string;
    supportsLyria4MultiTurn: boolean;
    isPrimaryPostListen?: boolean;
  }>;
}

export interface LyriaCapabilitiesClient {
  providerId: 'google_lyria';
  activeModel: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
  fallbackModel?: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
  paidGateEnabled: boolean;
  liveExecutionReady: boolean;
  mockTestModeAllowed?: boolean;
  mockModeEnabled?: boolean;
  engineSettings?: ProducerEngineSettingsClient;
  oneTimeTest?: {
    enforced: boolean;
    status: 'locked' | 'armed' | 'consumed';
    armed: boolean;
    maxCalls: number;
    callsUsed: number;
    remainingCalls: number;
    targetModel: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
    reasonAr?: string;
  };
  retryPolicy?: {
    autoRetryPaidCalls: false;
    autoFallbackPaidModel: false;
    maxUpstreamAttemptsPerRequest: 1;
    policySummaryAr: string;
  };
  activationNoticeAr: string;
  models: Array<{
    modelId: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
    displayName: string;
    maxDurationSec: number;
    supportsMultiTurnEditing: boolean;
    supportsInstrumentalReferenceAudio: boolean;
    supportsVocalReferenceAudio: boolean;
    notesAr: string[];
  }>;
}

export const STAGE_LABELS_AR: Record<ProducerStage, string> = {
  work_type: 'نوع العمل',
  lyrics: 'الكلمات',
  musical_style: 'اللون الموسيقي',
  rhythm_energy: 'الإيقاع والطاقة',
  vocal_performance: 'الصوت والأداء',
  arrangement: 'التوزيع والآلات',
  extra_details: 'تفاصيل إضافية',
  review: 'مراجعة الطلب',
  generating: 'جاري الإنتاج',
  completed: 'مكتمل',
};

export const PRODUCTION_PHASE_STEPS: Array<{
  id: ProductionPhaseStatus;
  labelAr: string;
}> = [
  { id: 'ready', labelAr: 'قيد الانتظار' },
  { id: 'sending_request', labelAr: 'إرسال الطلب' },
  { id: 'generating_music', labelAr: 'إنتاج الموسيقى' },
  { id: 'preparing_audio', labelAr: 'تجهيز الصوت' },
  { id: 'completed', labelAr: 'مكتمل' },
];

export const PHASE_LABEL_MAP_AR: Record<ProductionPhaseStatus, string> = {
  ready: 'قيد الانتظار / جاهز للإنتاج',
  sending_request: 'جارٍ إرسال الطلب',
  generating_music: 'جارٍ إنتاج الموسيقى والغناء',
  preparing_audio: 'جارٍ تجهيز الملف الصوتي',
  completed: 'اكتمل الإنتاج',
  failed: 'تعذر الإنتاج',
};

export const LIFECYCLE_STATUS_LABELS_AR: Record<JobLifecycleStatus, string> = {
  awaiting_lyria_activation: 'بانتظار التفعيل',
  pending: 'قيد الانتظار (Pending)',
  queued: 'قيد الانتظار (Pending)',
  processing: 'قيد المعالجة (Processing)',
  completed: 'مكتمل (Completed)',
  failed: 'فشل (Failed)',
};

export function createDefaultClientSpec(
  defaultDialect?: string,
  excludedInstruments?: string[]
): ProducerSpecClient {
  return {
    title: '',
    dialect: defaultDialect || undefined,
    includedInstruments: [],
    excludedInstruments: excludedInstruments ? [...excludedInstruments] : [],
    pronunciationRules: [],
    lyricsStatus: 'missing',
    rawLyrics: '',
    approvedLyrics: '',
    durationSec: 120,
    introStyle: 'مقدمة موسيقية قصيرة تمهّد لدخول الغناء',
    chorusEmphasis: 'لازمة متكررة واضحة ومميزة',
    raddatEnabled: false,
    outroStyle: 'خاتمة متدرجة فخمة',
    vocalClarity: 'studio_front',
    preferredFormat: 'mp3',
    skippedStages: [],
  };
}

export async function getProducerAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // ignore token refresh failure; server returns 401 cleanly
    }
  }
  return headers;
}
