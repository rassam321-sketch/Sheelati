import crypto from 'crypto';
import { createPersistentMapStore } from '../persistentStore';
import { audioAssetManager } from './AudioAssetManager';
import { composeIntelligentLyriaPrompt } from './IntelligentMusicPromptComposer';
import {
  InstrumentalReferenceAudioInput,
  LyriaGateError,
  lyriaProviderAdapter,
  mockLyriaTestAdapter,
} from './LyriaProviderAdapter';
import {
  ComposedPrompt13,
  JobLifecycleStatus,
  LyriaModelId,
  PreviewSlotNumber,
  PreviewVariantLetter,
  ProducerGenerationJob,
  ProducerGenerationResult,
  ProducerPreviewRecord,
  ProducerSpec,
  ProductionPhaseStatus,
  StateTransitionEntry,
} from './types';

export interface StartGenerationInput {
  ownerId: string;
  musicRequestId: string;
  spec: ProducerSpec;
  userApproved: boolean;
  existingPrompt?: ComposedPrompt13;
  versionNumber?: number;
  targetModel?: LyriaModelId;
  reasonAr?: string;
  previousInteractionId?: string;
  editInstructionEn?: string;
  instrumentalReferenceAudio?: InstrumentalReferenceAudioInput;
  previewSlot?: PreviewSlotNumber;
  idempotencyKey?: string;
  allowFallbackToLyria35?: boolean;
  mockTestMode?: boolean;
  mockSimulateFailure?: boolean;
}

export interface StartGenerationOutput {
  composedPrompt: ComposedPrompt13;
  job: ProducerGenerationJob;
  result: ProducerGenerationResult;
  preview: ProducerPreviewRecord;
  deduplicated?: boolean;
}

export interface RequestPreviewsSummary {
  previews: ProducerPreviewRecord[];
  realPreviews: ProducerPreviewRecord[];
  mockPreviews: ProducerPreviewRecord[];
  realPreviewCount: number;
  mockPreviewCount: number;
  maxRealPreviews: 3;
}

export const PRODUCTION_PHASE_LABELS_AR: Record<ProductionPhaseStatus, string> = {
  ready: 'قيد الانتظار / جاهز للإنتاج',
  sending_request: 'جارٍ إرسال الطلب',
  generating_music: 'جارٍ إنتاج الموسيقى والغناء',
  preparing_audio: 'جارٍ تجهيز الملف الصوتي',
  completed: 'اكتمل الإنتاج',
  failed: 'تعذر الإنتاج',
};

const SLOT_TO_VARIANT: Record<PreviewSlotNumber, PreviewVariantLetter> = {
  1: 'A',
  2: 'B',
  3: 'C',
};

const jobStore = createPersistentMapStore<ProducerGenerationJob>('producer_generation_jobs');
const resultStore = createPersistentMapStore<ProducerGenerationResult>('producer_generation_results');
const previewStore = createPersistentMapStore<ProducerPreviewRecord>('producer_generation_previews');

interface CompletedIdempotencyEntry {
  jobId: string;
  resultId: string;
  previewId: string;
  composedPrompt: ComposedPrompt13;
  createdAtMs: number;
}

const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
const inFlightByKey = new Map<string, Promise<StartGenerationOutput>>();
const completedByKey = new Map<string, CompletedIdempotencyEntry>();

function normalizeSlot(slot?: number): PreviewSlotNumber {
  if (slot === 2) return 2;
  if (slot === 3) return 3;
  return 1;
}

/**
 * MusicGenerationManager:
 * Orchestrates approved production requests with:
 * - Idempotency & duplicate-click protection (prevents accidental double paid execution)
 * - Auditable timestamped lifecycle state transitions (`pending` -> `processing` -> `completed` | `failed`)
 * - Strict isolation between Mock QA test files (`countsTowardRealQuota: false`) and the 3 real Lyria preview slots
 * - Zero external Google API calls during Mock / `$0` safe development mode
 * - Zero blind auto-retry on paid upstream calls
 */
export class MusicGenerationManager {
  private resolveNextSlot(
    musicRequestId: string,
    ownerId: string,
    isMockTest: boolean,
    explicitSlot?: number
  ): PreviewSlotNumber {
    if (explicitSlot === 1 || explicitSlot === 2 || explicitSlot === 3) {
      return explicitSlot;
    }
    const summary = this.listPreviewsSummaryForRequest(musicRequestId, ownerId, false);
    const pool = isMockTest ? summary.mockPreviews : summary.realPreviews;
    const usedSlots = new Set(pool.map((p) => p.slotNumber));
    if (!usedSlots.has(1)) return 1;
    if (!usedSlots.has(2)) return 2;
    if (!usedSlots.has(3)) return 3;
    return 3;
  }

  private recordJobTransition(
    job: ProducerGenerationJob,
    phaseStatus: ProductionPhaseStatus,
    status: JobLifecycleStatus,
    statusMessageAr: string
  ) {
    const ts = new Date().toISOString();
    const labelAr = PRODUCTION_PHASE_LABELS_AR[phaseStatus];
    job.phaseStatus = phaseStatus;
    job.phaseLabelAr = labelAr;
    job.status = status;
    job.statusMessageAr = statusMessageAr;
    job.updatedAt = ts;
    job.stateHistory.push({
      status,
      phaseStatus,
      labelAr,
      timestamp: ts,
    });
    jobStore.set(job.jobId, job);
  }

  async runGeneration(input: StartGenerationInput): Promise<StartGenerationOutput> {
    if (!input.userApproved) {
      throw new Error('USER_APPROVAL_REQUIRED: يجب اعتماد المواصفات صراحةً من المستخدم قبل بدء الإنتاج.');
    }

    const caps = lyriaProviderAdapter.getProviderCapabilities(input.targetModel || 'lyria-4');
    const useMockHarness = Boolean(
      caps.mockTestModeAllowed &&
        (input.mockTestMode === true ||
          (input.mockTestMode !== false && caps.engineSettings.mockModeEnabled))
    );

    const previewSlot = this.resolveNextSlot(
      input.musicRequestId,
      input.ownerId,
      useMockHarness,
      input.previewSlot
    );
    const modeKey = useMockHarness
      ? input.mockSimulateFailure
        ? 'mock_fail'
        : 'mock'
      : 'live';
    const rawKey = (input.idempotencyKey || '').trim();
    const scopedIdempotencyKey = rawKey
      ? `${input.ownerId}:${input.musicRequestId}:${rawKey}`
      : `${input.ownerId}:${input.musicRequestId}:slot${previewSlot}:v${input.versionNumber || 1}:${modeKey}`;

    // 1) Duplicate in-flight protection (rapid double-clicks share the exact single flight)
    const activeFlight = inFlightByKey.get(scopedIdempotencyKey);
    if (activeFlight) {
      const out = await activeFlight;
      return { ...out, deduplicated: true };
    }

    // 2) Recently completed idempotency check (only when client supplied an explicit idempotencyKey)
    if (rawKey) {
      const cached = completedByKey.get(scopedIdempotencyKey);
      if (cached && Date.now() - cached.createdAtMs < IDEMPOTENCY_TTL_MS) {
        const existingJob = jobStore.get(cached.jobId);
        const existingResult = resultStore.get(cached.resultId);
        const existingPreview = previewStore.get(cached.previewId);
        if (existingJob && existingResult && existingPreview) {
          return {
            composedPrompt: cached.composedPrompt,
            job: existingJob,
            result: existingResult,
            preview: existingPreview,
            deduplicated: true,
          };
        }
      }
    }

    const executionPromise = this.executeGenerationInternal({
      ...input,
      mockTestMode: useMockHarness,
      previewSlot,
      idempotencyKey: rawKey || undefined,
    });

    inFlightByKey.set(scopedIdempotencyKey, executionPromise);
    try {
      const output = await executionPromise;
      if (rawKey && output.job.phaseStatus !== 'failed') {
        completedByKey.set(scopedIdempotencyKey, {
          jobId: output.job.jobId,
          resultId: output.result.resultId,
          previewId: output.preview.previewId,
          composedPrompt: output.composedPrompt,
          createdAtMs: Date.now(),
        });
      }
      return output;
    } finally {
      inFlightByKey.delete(scopedIdempotencyKey);
    }
  }

  private async executeGenerationInternal(
    input: StartGenerationInput & { previewSlot: PreviewSlotNumber; mockTestMode: boolean }
  ): Promise<StartGenerationOutput> {
    const modelId: LyriaModelId = input.targetModel || 'lyria-4';
    const slotNumber = normalizeSlot(input.previewSlot);
    const variant = SLOT_TO_VARIANT[slotNumber];
    const caps = lyriaProviderAdapter.getProviderCapabilities(modelId);
    const modelCap = lyriaProviderAdapter.getModelCapability(modelId);
    const useMockHarness = Boolean(input.mockTestMode && caps.mockTestModeAllowed);

    // Strictly 1 upstream request total during One-Time Test: never make extra Gemini text enrichment calls
    const allowGeminiPromptEnrichment = Boolean(
      !useMockHarness && caps.liveExecutionReady && !caps.oneTimeTest.enforced
    );

    const composedPrompt =
      input.existingPrompt ||
      (await composeIntelligentLyriaPrompt({
        spec: input.spec,
        versionNumber: input.versionNumber || 1,
        targetModel: modelId,
        reasonAr: input.reasonAr,
        revisionHintEn: input.editInstructionEn,
        enrichWithGemini: allowGeminiPromptEnrichment,
      }));

    const nowIso = new Date().toISOString();
    const jobId = `pjob_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const resultId = `pres_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const previewId = `pprev_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

    // STRICT DEVELOPMENT STANDBY GATE: Save request, prompt & real preview slot honestly without paid call or fake singing
    if (!caps.liveExecutionReady && !useMockHarness) {
      const standbyHistory: StateTransitionEntry[] = [
        {
          status: 'awaiting_lyria_activation',
          phaseStatus: 'ready',
          labelAr: PRODUCTION_PHASE_LABELS_AR.ready,
          timestamp: nowIso,
        },
      ];

      const standbyMsgAr = caps.paidGateEnabled
        ? caps.oneTimeTest.status === 'consumed'
          ? 'تم استهلاك استدعاء التجربة الواحدة (One-Time Test: 1/1) وإقفال الاستدعاءات المدفوعة تلقائياً لحماية رصيدك. لم يتم إرسال أي طلب إضافي.'
          : 'تم حفظ الطلب والبرومبت بنجاح دون تنفيذ مدفوع: حارس التجربة الواحدة (One-Time Test) مقفل بانتظار موافقتك الصريحة لتسليح استدعاء واحد فقط.'
        : 'تم اعتماد المواصفات وتجهيز برومبت الإنتاج (١٣ بنداً) وحفظ الطلب بحالة جاهز للإنتاج. المحرك المدفوع Google Lyria 4 مغلق حالياً في وضع التطوير ($0) دون أي استدعاء مدفوع أو صوت بديل.';

      const job: ProducerGenerationJob = {
        jobId,
        musicRequestId: input.musicRequestId,
        promptVersionId: composedPrompt.versionId,
        promptVersionNumber: composedPrompt.versionNumber,
        ownerId: input.ownerId,
        providerId: 'google_lyria',
        modelId,
        status: 'awaiting_lyria_activation',
        phaseStatus: 'ready',
        phaseLabelAr: PRODUCTION_PHASE_LABELS_AR.ready,
        stateHistory: standbyHistory,
        previewSlot: slotNumber,
        previewId,
        idempotencyKey: input.idempotencyKey,
        isMockTest: false,
        countsTowardRealQuota: true,
        providerFallbackUsed: false,
        canManualRetry: false,
        userApproved: true,
        paidGateEnabled: caps.paidGateEnabled,
        estimatedCostUsd: modelCap.estimatedCostPerCallUsd,
        actualCostUsd: 0,
        retriesAttempted: 0,
        statusMessageAr: standbyMsgAr,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const result: ProducerGenerationResult = {
        resultId,
        jobId,
        previewId,
        previewSlot: slotNumber,
        musicRequestId: input.musicRequestId,
        promptVersionId: composedPrompt.versionId,
        promptVersionNumber: composedPrompt.versionNumber,
        ownerId: input.ownerId,
        modelId,
        status: 'awaiting_lyria_activation',
        isTrueLyriaAudio: false,
        isMockTest: false,
        countsTowardRealQuota: true,
        providerFallbackUsed: false,
        explanationAr: standbyMsgAr,
        createdAt: nowIso,
      };

      const preview: ProducerPreviewRecord = {
        previewId,
        musicRequestId: input.musicRequestId,
        ownerId: input.ownerId,
        jobId,
        promptVersionId: composedPrompt.versionId,
        promptVersionNumber: composedPrompt.versionNumber,
        slotNumber,
        variant,
        title: input.spec.title || 'عمل موسيقي جديد',
        musicalStyle: input.spec.musicalStyle,
        dialect: input.spec.dialect,
        providerModel: modelId,
        displayProviderLabelAr: `Google ${modelId} (بانتظار التفعيل المدفوع)`,
        generationStatus: 'awaiting_lyria_activation',
        lifecycleStatus: 'awaiting_lyria_activation',
        phaseStatus: 'ready',
        stateHistory: [...standbyHistory],
        isTrueLyriaAudio: false,
        isMockTest: false,
        countsTowardRealQuota: true,
        isSelected: slotNumber === 1,
        explanationAr: result.explanationAr,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      jobStore.set(jobId, job);
      resultStore.set(resultId, result);
      this.savePreviewSlot(preview);
      return { composedPrompt, job, result, preview };
    }

    // ACTIVE EXECUTION PATH:
    // Explicitly records full lifecycle transitions: pending -> processing -> completed | failed
    const countsTowardRealQuota = !useMockHarness;
    const job: ProducerGenerationJob = {
      jobId,
      musicRequestId: input.musicRequestId,
      promptVersionId: composedPrompt.versionId,
      promptVersionNumber: composedPrompt.versionNumber,
      ownerId: input.ownerId,
      providerId: useMockHarness ? 'mock_lyria_qa_harness' : 'google_lyria',
      modelId,
      status: 'pending',
      phaseStatus: 'ready',
      phaseLabelAr: PRODUCTION_PHASE_LABELS_AR.ready,
      stateHistory: [
        {
          status: 'pending',
          phaseStatus: 'ready',
          labelAr: PRODUCTION_PHASE_LABELS_AR.ready,
          timestamp: nowIso,
        },
      ],
      previewSlot: slotNumber,
      previewId,
      idempotencyKey: input.idempotencyKey,
      isMockTest: useMockHarness,
      countsTowardRealQuota,
      providerFallbackUsed: false,
      canManualRetry: false,
      userApproved: true,
      paidGateEnabled: !useMockHarness,
      estimatedCostUsd: useMockHarness ? 0 : modelCap.estimatedCostPerCallUsd,
      actualCostUsd: 0,
      retriesAttempted: 0,
      statusMessageAr: useMockHarness
        ? `الطلب قيد الانتظار (Pending) في بيئة الاختبار المجانية Mock QA — خانة الاختبار ${slotNumber} ($0).`
        : 'الطلب قيد الانتظار (Pending) تمهيداً للإرسال إلى محرك Google Lyria...',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    jobStore.set(jobId, job);

    const promptToSend =
      input.previousInteractionId && input.editInstructionEn
        ? input.editInstructionEn
        : composedPrompt.fullPromptEn;

    try {
      // Transition: processing (sending_request)
      this.recordJobTransition(
        job,
        'sending_request',
        'processing',
        useMockHarness
          ? 'جارٍ إرسال الطلب إلى محرك الاختبار المحلي Mock QA (التكلفة $0 — بدون اتصال بـ Google API)...'
          : 'جارٍ إرسال الطلب المعتمد إلى محرك Google Lyria...'
      );

      // Transition: processing (generating_music)
      this.recordJobTransition(
        job,
        'generating_music',
        'processing',
        useMockHarness
          ? 'جارٍ اختبار انتقال حالات النظام في وضع Mock QA (بدون توليد صوت اصطناعي — $0)...'
          : 'جارٍ إنتاج الموسيقى والغناء فعلياً عبر محرك Google Lyria...'
      );

      // Single dispatch ONLY — ZERO automatic paid retries and ZERO automatic fallback to another paid model
      const execRes = useMockHarness
        ? await mockLyriaTestAdapter.execute({
            jobId,
            requestId: input.musicRequestId,
            modelId,
            promptEn: promptToSend,
            preferredFormat: 'wav',
            slotNumber,
            simulateFailure: Boolean(input.mockSimulateFailure),
          })
        : await lyriaProviderAdapter.execute({
            jobId,
            requestId: input.musicRequestId,
            modelId,
            promptEn: promptToSend,
            preferredFormat: input.spec.preferredFormat,
            previousInteractionId: input.previousInteractionId,
            instrumentalReferenceAudio: input.instrumentalReferenceAudio,
            allowFallbackToLyria35: false,
          });

      // STRICT NO-FAKE-AUDIO & NO-FAKE-COMPLETED RULE:
      // Mock QA mode NEVER stores synthetic tones and NEVER marks an unproduced song as Completed.
      if (execRes.isMockTest || !execRes.isTrueLyriaAudio || !execRes.audioBuffer || !execRes.mimeType || !execRes.extension) {
        if (!execRes.isMockTest) {
          throw new LyriaGateError(
            'LYRIA_MISSING_REAL_AUDIO',
            'لم يُرجع محرك الغناء ملفاً صوتياً غنائياً حقيقياً صالحاً للتشغيل.',
            false,
            true
          );
        }

        const mockNoAudioMsgAr =
          'لم يتم إنتاج الأغنية بعد. يرجى التحقق من تفعيل محرك الغناء. (وضع Mock مخصص لاختبار الواجهات وحالات النظام فقط بدون تشغيل أي نغمة اصطناعية ولا يُحتسب ضمن المعاينات الحقيقية الثلاث).';
        job.modelId = execRes.modelId;
        job.actualCostUsd = 0;
        this.recordJobTransition(job, 'ready', 'awaiting_lyria_activation', mockNoAudioMsgAr);

        const doneIso = job.updatedAt;
        const mockResult: ProducerGenerationResult = {
          resultId,
          jobId,
          previewId,
          previewSlot: slotNumber,
          musicRequestId: input.musicRequestId,
          promptVersionId: composedPrompt.versionId,
          promptVersionNumber: composedPrompt.versionNumber,
          ownerId: input.ownerId,
          modelId: execRes.modelId,
          status: 'awaiting_lyria_activation',
          isTrueLyriaAudio: false,
          isMockTest: true,
          countsTowardRealQuota: false,
          providerFallbackUsed: false,
          explanationAr: mockNoAudioMsgAr,
          createdAt: doneIso,
        };
        resultStore.set(resultId, mockResult);

        const mockPreview: ProducerPreviewRecord = {
          previewId,
          musicRequestId: input.musicRequestId,
          ownerId: input.ownerId,
          jobId,
          promptVersionId: composedPrompt.versionId,
          promptVersionNumber: composedPrompt.versionNumber,
          slotNumber,
          variant,
          title: input.spec.title || 'عمل موسيقي جديد',
          musicalStyle: input.spec.musicalStyle,
          dialect: input.spec.dialect,
          providerModel: execRes.modelId,
          displayProviderLabelAr: 'اختبار واجهات فقط (Mock UI — بدون صوت تجريبي)',
          generationStatus: 'awaiting_lyria_activation',
          lifecycleStatus: 'awaiting_lyria_activation',
          phaseStatus: 'ready',
          stateHistory: [...job.stateHistory],
          isTrueLyriaAudio: false,
          isMockTest: true,
          countsTowardRealQuota: false,
          isSelected: true,
          explanationAr: mockNoAudioMsgAr,
          createdAt: nowIso,
          updatedAt: doneIso,
        };
        this.savePreviewSlot(mockPreview);

        return { composedPrompt, job, result: mockResult, preview: mockPreview };
      }

      // GENUINE GOOGLE LYRIA AUDIO PATH ONLY:
      this.recordJobTransition(
        job,
        'preparing_audio',
        'processing',
        'جارٍ تجهيز الملف الغنائي الحقيقي وحفظه في التخزين الخاص الآمن للمعاينة...'
      );

      const finalDurationSec = execRes.durationSecHint || input.spec.durationSec;
      const storedAsset = await audioAssetManager.saveLyriaAudio({
        ownerId: input.ownerId,
        musicRequestId: input.musicRequestId,
        jobId,
        modelId: execRes.modelId,
        variant,
        kind: 'preview',
        isMockTest: false,
        buffer: execRes.audioBuffer,
        mimeType: execRes.mimeType,
        extension: execRes.extension,
        durationSec: finalDurationSec,
      });

      // Transition: completed (ONLY reached for genuine validated Google Lyria audio)
      job.modelId = execRes.modelId;
      job.actualCostUsd = execRes.estimatedCostUsd;
      job.providerFallbackUsed = execRes.providerFallbackUsed;
      this.recordJobTransition(
        job,
        'completed',
        'completed',
        `اكتمل إنتاج المعاينة رقم ${slotNumber} فعلياً عبر ${execRes.modelId} بنجاح.`
      );

      const completedIso = job.updatedAt;
      const explanationAr = execRes.providerFallbackUsed
        ? `تم إنتاج هذه المعاينة عبر النموذج الاحتياطي الموثّق ${execRes.modelId} بعد تعذر الوصول لـ Lyria 4.`
        : `تم إنتاج هذا الملف الصوتي فعلياً عبر ${execRes.modelId}.`;

      const displayProviderLabelAr = `Google ${execRes.modelId}`;

      const result: ProducerGenerationResult = {
        resultId,
        jobId,
        previewId,
        previewSlot: slotNumber,
        musicRequestId: input.musicRequestId,
        promptVersionId: composedPrompt.versionId,
        promptVersionNumber: composedPrompt.versionNumber,
        ownerId: input.ownerId,
        modelId: execRes.modelId,
        status: 'ready',
        providerInteractionId: execRes.providerInteractionId,
        sungLyricsTranscript: execRes.sungLyricsTranscript,
        audioAssetId: storedAsset.assetId,
        audioStreamUrl: storedAsset.streamUrl,
        mimeType: storedAsset.mimeType,
        durationSec: storedAsset.durationSec,
        byteSize: storedAsset.byteSize,
        isTrueLyriaAudio: true,
        isMockTest: false,
        countsTowardRealQuota: true,
        providerFallbackUsed: execRes.providerFallbackUsed,
        explanationAr,
        createdAt: completedIso,
      };
      resultStore.set(resultId, result);

      const preview: ProducerPreviewRecord = {
        previewId,
        musicRequestId: input.musicRequestId,
        ownerId: input.ownerId,
        jobId,
        promptVersionId: composedPrompt.versionId,
        promptVersionNumber: composedPrompt.versionNumber,
        slotNumber,
        variant,
        title: input.spec.title || 'عمل موسيقي جديد',
        musicalStyle: input.spec.musicalStyle,
        dialect: input.spec.dialect,
        providerModel: execRes.modelId,
        displayProviderLabelAr,
        generationStatus: 'ready',
        lifecycleStatus: 'completed',
        phaseStatus: 'completed',
        stateHistory: [...job.stateHistory],
        audioAssetId: storedAsset.assetId,
        audioUrl: storedAsset.streamUrl,
        mimeType: storedAsset.mimeType,
        durationSec: storedAsset.durationSec,
        byteSize: storedAsset.byteSize,
        isTrueLyriaAudio: true,
        isMockTest: false,
        countsTowardRealQuota: true,
        providerInteractionId: execRes.providerInteractionId,
        sungLyricsTranscript: execRes.sungLyricsTranscript,
        isSelected: true,
        explanationAr,
        createdAt: nowIso,
        updatedAt: completedIso,
      };
      this.savePreviewSlot(preview);

      return { composedPrompt, job, result, preview };
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : 'تعذر إتمام التوليد عبر Google Lyria.';
      const errCode = err instanceof LyriaGateError ? err.code : 'LYRIA_EXECUTION_FAILED';
      const mayHaveExecuted =
        err instanceof LyriaGateError ? err.mayHaveExecutedUpstream : true;

      job.errorCode = errCode;
      job.errorMessage = errMsg;
      job.canManualRetry = !mayHaveExecuted;
      this.recordJobTransition(
        job,
        'failed',
        'failed',
        mayHaveExecuted
          ? `${errMsg} — تم إيقاف إعادة المحاولة التلقائية حمايةً من التكرار؛ يرجى مراجعة حالة الطلب قبل إعادة الإرسال يدوياً.`
          : errMsg
      );

      const failedIso = job.updatedAt;
      const failedResult: ProducerGenerationResult = {
        resultId,
        jobId,
        previewId,
        previewSlot: slotNumber,
        musicRequestId: input.musicRequestId,
        promptVersionId: composedPrompt.versionId,
        promptVersionNumber: composedPrompt.versionNumber,
        ownerId: input.ownerId,
        modelId,
        status: 'failed',
        isTrueLyriaAudio: false,
        isMockTest: useMockHarness,
        countsTowardRealQuota: !useMockHarness,
        explanationAr: job.statusMessageAr,
        createdAt: failedIso,
      };
      resultStore.set(resultId, failedResult);

      const failedPreview: ProducerPreviewRecord = {
        previewId,
        musicRequestId: input.musicRequestId,
        ownerId: input.ownerId,
        jobId,
        promptVersionId: composedPrompt.versionId,
        promptVersionNumber: composedPrompt.versionNumber,
        slotNumber,
        variant,
        title: input.spec.title || 'عمل موسيقي جديد',
        musicalStyle: input.spec.musicalStyle,
        dialect: input.spec.dialect,
        providerModel: modelId,
        displayProviderLabelAr: useMockHarness
          ? 'محرك الاختبار المحلي (Mock QA — حالة فشل متعمّدة)'
          : `Google ${modelId}`,
        generationStatus: 'failed',
        lifecycleStatus: 'failed',
        phaseStatus: 'failed',
        stateHistory: [...job.stateHistory],
        isTrueLyriaAudio: false,
        isMockTest: useMockHarness,
        countsTowardRealQuota: !useMockHarness,
        isSelected: false,
        explanationAr: job.statusMessageAr,
        createdAt: nowIso,
        updatedAt: failedIso,
      };
      previewStore.set(previewId, failedPreview);

      return { composedPrompt, job, result: failedResult, preview: failedPreview };
    }
  }

  private savePreviewSlot(newPreview: ProducerPreviewRecord) {
    // Deselect other previews ONLY within the same quota pool (mock vs real) so they never interfere
    if (newPreview.isSelected) {
      for (const existing of previewStore.values()) {
        if (
          existing.musicRequestId === newPreview.musicRequestId &&
          existing.ownerId === newPreview.ownerId &&
          existing.isMockTest === newPreview.isMockTest &&
          existing.isSelected
        ) {
          existing.isSelected = false;
          previewStore.set(existing.previewId, existing);
        }
      }
    }
    previewStore.set(newPreview.previewId, newPreview);
  }

  getJob(jobId: string): ProducerGenerationJob | undefined {
    return jobStore.get(jobId);
  }

  getJobSnapshot(
    jobId: string,
    requesterUid: string,
    isAdmin = false
  ): {
    job: ProducerGenerationJob;
    result?: ProducerGenerationResult;
    preview?: ProducerPreviewRecord;
  } | null {
    const job = jobStore.get(jobId);
    if (!job) return null;
    if (job.ownerId !== requesterUid && !isAdmin) return null;

    let matchedResult: ProducerGenerationResult | undefined;
    for (const r of resultStore.values()) {
      if (r.jobId === jobId) {
        matchedResult = r;
        break;
      }
    }
    const matchedPreview = job.previewId ? previewStore.get(job.previewId) : undefined;
    return { job, result: matchedResult, preview: matchedPreview };
  }

  listPreviewsSummaryForRequest(
    musicRequestId: string,
    requesterUid: string,
    isAdmin = false
  ): RequestPreviewsSummary {
    const realBySlot = new Map<PreviewSlotNumber, ProducerPreviewRecord>();
    const mockBySlot = new Map<PreviewSlotNumber, ProducerPreviewRecord>();
    const all: ProducerPreviewRecord[] = [];

    for (const preview of previewStore.values()) {
      if (preview.musicRequestId !== musicRequestId) continue;
      if (preview.ownerId !== requesterUid && !isAdmin) continue;
      all.push(preview);
    }

    all.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    for (const preview of all) {
      if (preview.isMockTest) {
        mockBySlot.set(preview.slotNumber, preview);
      } else {
        realBySlot.set(preview.slotNumber, preview);
      }
    }

    const realPreviews = ([1, 2, 3] as PreviewSlotNumber[])
      .map((s) => realBySlot.get(s))
      .filter((p): p is ProducerPreviewRecord => Boolean(p));

    const mockPreviews = ([1, 2, 3] as PreviewSlotNumber[])
      .map((s) => mockBySlot.get(s))
      .filter((p): p is ProducerPreviewRecord => Boolean(p));

    return {
      previews: [...realPreviews, ...mockPreviews],
      realPreviews,
      mockPreviews,
      realPreviewCount: realPreviews.filter((p) => p.countsTowardRealQuota !== false).length,
      mockPreviewCount: mockPreviews.length,
      maxRealPreviews: 3,
    };
  }

  listPreviewsForRequest(
    musicRequestId: string,
    requesterUid: string,
    isAdmin = false
  ): ProducerPreviewRecord[] {
    return this.listPreviewsSummaryForRequest(musicRequestId, requesterUid, isAdmin).previews;
  }

  ratePreview(
    previewId: string,
    requesterUid: string,
    rating: number,
    isAdmin = false
  ): ProducerPreviewRecord | null {
    const preview = previewStore.get(previewId);
    if (!preview) return null;
    if (preview.ownerId !== requesterUid && !isAdmin) return null;
    const clamped = Math.max(1, Math.min(5, Math.round(rating)));
    preview.rating = clamped;
    preview.updatedAt = new Date().toISOString();
    previewStore.set(previewId, preview);
    return preview;
  }

  selectPreview(
    previewId: string,
    requesterUid: string,
    isAdmin = false
  ): ProducerPreviewRecord | null {
    const target = previewStore.get(previewId);
    if (!target) return null;
    if (target.ownerId !== requesterUid && !isAdmin) return null;
    for (const p of previewStore.values()) {
      if (
        p.musicRequestId === target.musicRequestId &&
        p.ownerId === target.ownerId &&
        p.isMockTest === target.isMockTest
      ) {
        p.isSelected = p.previewId === previewId;
        p.updatedAt = new Date().toISOString();
        previewStore.set(p.previewId, p);
      }
    }
    return previewStore.get(previewId) || target;
  }

  /**
   * Verifies server-side that a previousInteractionId belongs to the authenticated user
   * before forwarding it to Google Lyria 4 multi-turn editing (multi-user session isolation).
   */
  findOwnedPreviewByInteractionId(
    interactionId: string,
    requesterUid: string,
    isAdmin = false
  ): ProducerPreviewRecord | null {
    const clean = interactionId.trim();
    if (!clean) return null;
    for (const p of previewStore.values()) {
      if (p.providerInteractionId !== clean) continue;
      if (p.ownerId === requesterUid || isAdmin) {
        return p;
      }
    }
    return null;
  }
}

export const musicGenerationManager = new MusicGenerationManager();
