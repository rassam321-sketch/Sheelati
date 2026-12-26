export type Language = 'ar' | 'en';
export type UserRole = 'super_admin' | 'admin' | 'support' | 'finance' | 'user';
export type PreviewVariant = 'A' | 'B' | 'C';
export type AudioFormat = 'wav_16' | 'wav_24' | 'mp3_320' | 'flac' | 'aac';

export interface AdminPermissions {
  manageUsers: boolean;
  manageOrders: boolean;
  managePricing: boolean;
  managePromos: boolean;
  manageProviders: boolean;
  manageVoices: boolean;
  viewLogs: boolean;
}

export interface AdminRecord {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'support' | 'finance';
  permissions: AdminPermissions;
  active: boolean;
  slotNumber: number; // 1..10 strict cap
  addedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  dialectPref?: string;
  role: UserRole;
  credits: number;
  subscriptionTier?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InstrumentSelection {
  id: string;
  intensity: number;
}

export interface VocalSettings {
  gender: 'male' | 'group';
  tone: string;
  intensity: number;
  singingStyle: string;
  ornamentation: string;
  dialect: string;
  performanceType: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
}

export interface ProductionSettings {
  mode: 'simple' | 'advanced';
  durationSec: number;
  introLengthSec: number;
  instrumentalIntro: boolean;
  vocalEntrance: string;
  chorusRepetition: number;
  outroStyle: string;
  reverb: number;
  echo: number;
  vocalBalance: number;
  quality: string;
  stereoWidth: number;
}

export interface ShaylaProject {
  id: string;
  ownerId: string;
  title: string;
  lyrics: string;
  tashkeelLyrics?: string;
  category: string;
  regionalStyle: string;
  maqam: string;
  mood: string;
  tempo: 'slow' | 'medium' | 'fast' | 'custom';
  bpm: number;
  instruments: InstrumentSelection[];
  vocalProfileId: string;
  vocalSettings: VocalSettings;
  productionSettings: ProductionSettings;
  lyricsRightsConfirmed: boolean;
  selectedPreviewId?: string;
  status: 'draft' | 'generating' | 'previews_ready' | 'purchased' | 'failed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedLyric {
  id: string;
  ownerId: string;
  projectId?: string;
  title: string;
  content: string;
  tashkeelContent?: string;
  category?: string;
  wordCount: number;
  charCount: number;
  meterNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type Phase2PreviewSlotStatus =
  | 'pending'
  | 'processing'
  | 'ready'
  | 'failed'
  | 'quota_exceeded'
  | 'cancelled';

export type GenerationMode =
  | 'instrumental_preview'
  | 'spoken_poetry_with_music'
  | 'rhythmic_spoken_poetry'
  | 'melodic_singing';

export interface StructuredLyricsSection {
  id: string;
  type: 'verse' | 'chorus' | 'response' | 'bridge';
  labelAr: string;
  labelEn: string;
  lines: string[];
  isRepeated: boolean;
  estimatedSyllables: number;
}

export interface LyricsPronunciationAmbiguity {
  word: string;
  lineNumber: number;
  reasonAr: string;
  reasonEn: string;
  suggestedDiacritic: string;
}

export interface StructuredLyricsAnalysis {
  originalLyrics: string;
  preservesOriginalText: true;
  detectedDialectAr: string;
  detectedDialectEn: string;
  dialectFeaturesAr: string[];
  estimatedMeterAr: string;
  rhymePatternAr: string;
  lineCount: number;
  wordCount: number;
  avgSyllablesPerLine: number;
  sections: StructuredLyricsSection[];
  repeatedLines: string[];
  pronunciationAmbiguities: LyricsPronunciationAmbiguity[];
  suggestedTashkeelLyrics: string;
  cadenceNotesAr: string;
  cadenceNotesEn: string;
  analysisSource: 'gemini' | 'deterministic_fallback';
}

export interface GenerationJob {
  id: string;
  ownerId: string;
  projectId: string;
  providerId?: string;
  providerName: string;
  providerMode: 'demo' | 'live';
  engineMode?: 'hybrid_demo' | 'real_ai';
  isTrueSinging?: boolean;
  generationMode?: GenerationMode;
  selectedVoiceId?: string;
  status:
    | 'queued'
    | 'pending'
    | 'processing'
    | 'ready'
    | 'completed'
    | 'partial_failure'
    | 'partial_failed'
    | 'quota_exceeded'
    | 'failed'
    | 'cancelled';
  previewStatuses?: Record<PreviewVariant, Phase2PreviewSlotStatus>;
  estimatedCostUsd?: number;
  totalDurationMs?: number;
  promptSummary?: string;
  errorCode?: string;
  errorMessage?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AudioPreview {
  id: string;
  ownerId: string;
  projectId: string;
  jobId: string;
  variant: PreviewVariant;
  labelAr: string;
  labelEn?: string;
  styleDescriptionAr?: string;
  styleDescriptionEn?: string;
  durationSec: number;
  waveform: number[];
  audioSeed: string;
  maqam?: string;
  bpm?: number;
  regionalStyle?: string;
  providerId?: string;
  providerMode: 'demo' | 'live';
  engineMode?: 'hybrid_demo' | 'real_ai';
  isTrueSinging?: boolean;
  generationMode?: GenerationMode;
  vocalEffectLabel?: 'none' | 'stereo_doubling';
  lyricsPreservedChars?: number;
  lyricsTruncated?: boolean;
  status?: Phase2PreviewSlotStatus;
  errorCode?: string;
  errorMessage?: string;
  assetId?: string;
  estimatedCostUsd?: number;
  isSelected: boolean;
  previewUrl?: string; // Ephemeral signed runtime URL (not stored permanently in DB)
  expiresAt?: number;
  vocalId?: string;
  vocalProfileId?: string;
  hasArtistVocal?: boolean;
  createdAt?: unknown;
}

export interface OrderRecord {
  id: string;
  ownerId: string;
  projectId: string;
  previewId: string;
  previewVariant: PreviewVariant;
  shaylaTitle: string;
  packageId: string;
  packageName: string;
  subtotalSar: number;
  vatRate: number;
  vatAmountSar: number;
  discountSar: number;
  totalSar: number;
  currency: 'SAR';
  promoCode?: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  paymentMode: 'demo' | 'live';
  gateway: string;
  transactionId: string;
  invoiceNumber: string;
  audioMeta?: {
    audioSeed: string;
    maqam: string;
    bpm: number;
    regionalStyle: string;
    reverb: number;
    echo: number;
    stereoWidth: number;
    noMusic: boolean;
  };
  shareToken?: string;
  downloadCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  ownerId: string;
  orderId: string;
  sessionId: string;
  gateway: string;
  mode: 'demo' | 'live';
  transactionId: string;
  amountSar: number;
  currency: 'SAR';
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AudioAsset {
  id: string;
  ownerId: string;
  projectId: string;
  orderId: string;
  format: AudioFormat;
  qualityLabel: string;
  durationSec: number;
  createdAt?: unknown;
}

export interface VideoProject {
  id: string;
  ownerId: string;
  projectId?: string;
  title: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  templateId: string;
  captionText?: string;
  imageCount: number;
  status: 'draft_coming_soon';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  type: 'info' | 'success' | 'warning' | 'billing';
  read: boolean;
  createdAt?: unknown;
}

export interface PricingPackage {
  id: string;
  nameAr: string;
  nameEn: string;
  audienceAr: string;
  audienceEn: string;
  priceSar: number;
  creditsIncluded: number;
  kind: 'single' | 'bundle' | 'upgrade' | 'subscription' | 'license' | 'addon';
  featuresAr: string[];
  featuresEn: string[];
  highlighted?: boolean;
}

export interface PromoCodeConfig {
  code: string;
  discountPercent: number;
  active: boolean;
  descriptionAr: string;
}

export interface PricingConfig {
  vatRate: number;
  currency: 'SAR';
  freeTrialCredits: number;
  regenerationCreditCost: number;
  packages: PricingPackage[];
  promoCodes: PromoCodeConfig[];
}

export interface VoiceProfileConfig {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  gender: 'male' | 'group';
  voiceCategory?: 'speech_voice' | 'rhythmic_spoken_poetry' | 'singing_voice' | 'group_vocal';
  voiceCategoryLabelAr?: string;
  geminiVoiceName?: string | null;
  toneAr: string;
  dialectAr: string;
  licensedConsentVerified: boolean;
  enabled: boolean;
  disabledReasonAr?: string;
  licenseType: 'provider_standard_tts' | 'synthetic_original' | 'consented_artist' | 'requires_paid_music_provider';
}

export interface PlatformSettings {
  maintenanceMode: boolean;
  maxLyricsChars: number;
  maxDailyGenerationsPerUser: number;
  musicProviderMode: 'demo' | 'external_pending';
  externalMusicProviderEnabled: boolean;
  geminiAssistantEnabled: boolean;
  videoModuleEnabled: boolean;
  demoCheckoutEnabled: boolean;
}

export interface StudioDraft {
  draftId: string;
  ownerId: string;
  studioType: 'shayla' | 'song' | 'zaffa';
  step: number;
  subGenre: string;
  title: string;
  lyrics: string;
  zaffaGroomName?: string;
  zaffaBrideName?: string;
  zaffaFamilyName?: string;
  dialect: string;
  voiceProfileId: string;
  regionalStyle: string;
  maqam: string;
  mood: string;
  bpm: number;
  durationSec: number;
  preferredFormat: 'wav' | 'mp3';
  instrumentalOnly: boolean;
  preferredProviderId: string;
  useApprovedTashkeel: boolean;
  selectedVariant: 'A' | 'B' | 'C';
  vocalBalance: number;
  masteringWarmth: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserMusicPreferenceRecord {
  uid: string;
  defaultDialect?: string;
  preferredWorkTypes?: string[];
  preferredStyles?: string[];
  preferredVocalCharacter?: string;
  excludedInstruments?: string[];
  preferredFormat?: 'mp3' | 'wav';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedMusicRequestRecord {
  requestId: string;
  ownerId: string;
  title: string;
  workType?: string;
  musicalStyle?: string;
  dialect?: string;
  rhythmEnergy?: string;
  bpmTarget?: number;
  vocalCharacter?: string;
  vocalDelivery?: string;
  arrangement?: string;
  includedInstruments?: string[];
  excludedInstruments?: string[];
  approvedLyrics?: string;
  durationSec?: number;
  preferredFormat?: 'mp3' | 'wav';
  stage: string;
  status: 'drafting' | 'review_ready' | 'awaiting_lyria_activation' | 'processing' | 'completed' | 'failed';
  latestPromptVersionId?: string;
  latestJobId?: string;
  latestResultId?: string;
  latestSummaryAr?: string;
  specSnapshot?: Record<string, unknown>;
  messagesSnapshot?: Array<Record<string, unknown>>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedPromptVersionRecord {
  versionId: string;
  ownerId: string;
  musicRequestId: string;
  versionNumber: number;
  targetModel: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
  fullPromptEn: string;
  summaryAr: string;
  reasonAr?: string;
  composedBy?: 'gemini_enriched' | 'deterministic_gulf_composer';
  lyricsPreservedVerbatim?: boolean;
  sections?: Record<string, unknown>;
  createdAt?: unknown;
}

export interface SavedGenerationResultRecord {
  resultId: string;
  ownerId: string;
  musicRequestId: string;
  jobId: string;
  promptVersionId: string;
  previewId?: string;
  previewSlot?: 1 | 2 | 3;
  modelId: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
  status: 'awaiting_lyria_activation' | 'ready' | 'failed';
  providerInteractionId?: string;
  sungLyricsTranscript?: string;
  audioAssetId?: string;
  mimeType?: string;
  durationSec?: number;
  byteSize?: number;
  isTrueLyriaAudio: boolean;
  isMockTest?: boolean;
  providerFallbackUsed?: boolean;
  explanationAr?: string;
  createdAt?: unknown;
}

export interface SavedGenerationPreviewRecord {
  previewId: string;
  ownerId: string;
  musicRequestId: string;
  jobId: string;
  promptVersionId: string;
  promptVersionNumber?: number;
  slotNumber: 1 | 2 | 3;
  variant: 'A' | 'B' | 'C';
  title?: string;
  musicalStyle?: string;
  dialect?: string;
  providerId: string;
  providerModel: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
  engineMode?: 'hybrid_demo' | 'real_ai';
  isTrueSinging?: boolean;
  isTrueLyriaAudio: boolean;
  isMockTest?: boolean;
  assetId?: string;
  audioUrl?: string;
  mimeType?: string;
  durationSec?: number;
  byteSize?: number;
  estimatedCostUsd?: number;
  status: 'awaiting_lyria_activation' | 'pending' | 'processing' | 'ready' | 'failed' | 'cancelled';
  phaseStatus?: 'ready' | 'sending_request' | 'generating_music' | 'preparing_audio' | 'completed' | 'failed';
  providerInteractionId?: string;
  sungLyricsTranscript?: string;
  rating?: number;
  isSelected: boolean;
  explanationAr?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}


