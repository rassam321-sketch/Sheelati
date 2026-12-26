export type PreviewVariant = 'A' | 'B' | 'C';

export type AudioFormat = 'wav_16' | 'wav_24' | 'mp3_320' | 'flac' | 'aac';

export interface InstrumentSelection {
  id: string;
  intensity: number; // 0 to 100
}

export interface ShaylaGenerationParams {
  projectId: string;
  userId: string;
  title: string;
  lyrics: string;
  category: string;
  regionalStyle: string;
  maqam: string;
  mood: string;
  tempo: 'slow' | 'medium' | 'fast' | 'custom';
  bpm: number;
  instruments: InstrumentSelection[];
  vocalProfileId: string;
  vocalGender: string;
  vocalTone: string;
  vocalIntensity: number;
  singingStyle: string;
  ornamentation: string;
  dialect: string;
  performanceType: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
  instrumentalOnly?: boolean;
  production: {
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
  };
  aiDirectionPrompt?: string;
}

export interface GeneratedPreviewResult {
  variant: PreviewVariant;
  labelAr: string;
  labelEn: string;
  styleDescriptionAr: string;
  styleDescriptionEn: string;
  durationSec: number;
  waveform: number[];
  previewToken: string;
  previewUrl: string;
  expiresAt: number;
  audioSeed: string;
  providerMode: 'demo' | 'live';
  bpm: number;
  maqam: string;
  vocalId?: string;
  vocalProfileId?: string;
  hasArtistVocal?: boolean;
}

export interface GenerationJobResult {
  jobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  providerName: string;
  providerMode: 'demo' | 'live';
  previews: GeneratedPreviewResult[];
  aiPromptUsed: string;
  createdAt: string;
  errorMessage?: string;
}

export interface MusicProvider {
  readonly id: string;
  readonly name: string;
  readonly mode: 'demo' | 'live';
  readonly isConfigured: boolean;
  generatePreviews(params: ShaylaGenerationParams): Promise<GenerationJobResult>;
  getGenerationStatus(jobId: string): Promise<{ jobId: string; status: GenerationJobResult['status'] }>;
  retrieveAudio(params: {
    audioSeed: string;
    variant: PreviewVariant;
    isMaster: boolean;
    format: AudioFormat;
    maqam: string;
    bpm: number;
    regionalStyle: string;
    reverb: number;
    echo: number;
    stereoWidth: number;
    noMusic?: boolean;
    vocalWavBuffer?: Buffer;
    performanceType?: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
    vocalBalance?: number;
  }): Promise<{ buffer: Buffer; mimeType: string; extension: string; actuallySupported: boolean }>;
  regeneratePreview(
    params: ShaylaGenerationParams,
    variant: PreviewVariant
  ): Promise<GeneratedPreviewResult>;
  cancelGeneration(jobId: string): Promise<{ cancelled: boolean }>;
}

export interface AudioProvider {
  createPreview(input: {
    projectId: string;
    userId: string;
    variant: PreviewVariant;
    audioSeed: string;
    maqam: string;
    bpm: number;
    regionalStyle: string;
    reverb: number;
    echo: number;
    stereoWidth: number;
    noMusic: boolean;
    vocalId?: string;
    vocalProfileId?: string;
    performanceType?: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
    vocalBalance?: number;
    durationSec?: number;
  }): {
    previewToken: string;
    previewUrl: string;
    expiresAt: number;
    waveform: number[];
    durationSec: number;
  };
  createFinalMaster(input: {
    orderId: string;
    projectId: string;
    userId: string;
    variant: PreviewVariant;
    audioSeed: string;
    format: AudioFormat;
    maqam: string;
    bpm: number;
    regionalStyle: string;
    reverb: number;
    echo: number;
    stereoWidth: number;
    noMusic: boolean;
    vocalId?: string;
    vocalProfileId?: string;
    performanceType?: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
    vocalBalance?: number;
  }): {
    downloadToken: string;
    downloadUrl: string;
    expiresAt: number;
    supportedFormats: Array<{
      format: AudioFormat;
      label: string;
      availableNow: boolean;
      noteAr: string;
      noteEn: string;
    }>;
  };
  convertFormat(buffer: Buffer, targetFormat: AudioFormat): Promise<{ buffer: Buffer; supported: boolean; reason?: string }>;
  normalizeAudio(samples: Float32Array, targetPeak?: number): Float32Array;
}

export interface VideoProjectConfig {
  projectId: string;
  title: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  templateId: string;
  audioUrl?: string;
}

export interface VideoProvider {
  readonly id: string;
  readonly name: string;
  readonly status: 'coming_soon' | 'configured';
  createProject(config: VideoProjectConfig): Promise<{ status: 'coming_soon'; message: string }>;
  addImages(projectId: string, imageIds: string[]): Promise<{ status: 'coming_soon'; message: string }>;
  synchronizeAudio(projectId: string, audioDurationSec: number): Promise<{ status: 'coming_soon'; message: string }>;
  renderVideo(projectId: string, resolution: '1080p' | '4k'): Promise<{ status: 'coming_soon'; message: string }>;
}

export type PaymentGatewayId = 'demo_moyasar' | 'demo_hyperpay' | 'demo_paytabs';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export interface PaymentSession {
  sessionId: string;
  orderId: string;
  userId: string;
  projectId: string;
  previewId: string;
  previewVariant: PreviewVariant;
  gateway: PaymentGatewayId;
  mode: 'demo' | 'live';
  merchantRef: string;
  subtotalSar: number;
  vatRate: number;
  vatAmountSar: number;
  discountSar: number;
  totalSar: number;
  currency: 'SAR';
  status: PaymentStatus;
  transactionId: string;
  invoiceNumber: string;
  verifiedAt?: string;
  lastWebhookId?: string;
  audioMeta: {
    audioSeed: string;
    maqam: string;
    bpm: number;
    regionalStyle: string;
    reverb: number;
    echo: number;
    stereoWidth: number;
    noMusic: boolean;
    vocalId?: string;
    vocalProfileId?: string;
    performanceType?: 'solo' | 'group' | 'chorus_response' | 'double_tracking' | 'stereo_doubling';
    vocalBalance?: number;
    lyrics?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PaymentWebhookPayload {
  webhookId: string;
  sessionId: string;
  orderId: string;
  merchantRef: string;
  amountSar: number;
  currency: string;
  event: 'payment.paid' | 'payment.failed' | 'payment.refunded' | 'payment.pending';
  signature: string;
}

export interface PaymentWebhookResult {
  ok: boolean;
  statusCode?: number;
  code?: string;
  session?: PaymentSession;
  error?: string;
}

export interface PaymentProvider {
  readonly mode: 'demo' | 'live';
  initiatePayment(input: {
    orderId: string;
    userId: string;
    projectId: string;
    previewId: string;
    previewVariant: PreviewVariant;
    gateway: PaymentGatewayId;
    subtotalSar: number;
    vatRate: number;
    discountSar: number;
    audioMeta: PaymentSession['audioMeta'];
  }): PaymentSession;
  verifyPayment(sessionId: string, userId: string): PaymentSession | null;
  handleWebhook(payload: PaymentWebhookPayload): PaymentWebhookResult;
  refundPayment(sessionId: string): PaymentSession | null;
}
