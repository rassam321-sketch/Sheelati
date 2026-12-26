import {
  getProviderAdapter,
  resolveConfiguredTrueSingingAdapter,
} from '../../providers/adapters/providerRegistry';
import {
  AudioGenerationError,
  CanonicalVocalClassification,
  classifyGenerationMode,
  MusicProviderAdapter,
  StudioType,
} from '../../providers/adapters/types';
import { PreviewVariant, ShaylaGenerationParams } from '../../providers/types';
import { analyzeAndStructureArabicLyrics } from '../arabicLyricsEngine';
import {
  INSTRUMENT_PROMPTS_EN,
  MAQAM_PROMPTS_EN,
  MOOD_PROMPTS_EN,
  SAUDI_GULF_STYLES,
  VariantMusicalDirection,
} from '../gulfStyleEngine';
import { savePrivateAudioAsset } from '../privateAudioStorage';
import { costEstimationService } from './costEstimationService';
import {
  generationJobService,
  ProductionConceptRecord,
  ProductionJobRecord,
} from './generationJobService';
import { songStructureService } from './songStructureService';
import { getStudioDefinition, getSubGenreDefinition } from './studioCatalog';
import { voiceProfileService } from './voiceProfileService';

export interface VocalProductionRequest {
  ownerId: string;
  projectId: string;
  studioType: StudioType;
  subGenre: string;
  title: string;
  lyrics: string;
  dialect: string;
  voiceProfileId: string;
  regionalStyle: string;
  maqam: string;
  mood: string;
  bpm: number;
  durationSec: number;
  instrumentalOnly?: boolean;
  preferredProviderId?: string;
  preferredFormat?: 'mp3' | 'wav';
  useApprovedTashkeel?: boolean;
  dryRunPlanOnly?: boolean;
  zaffaNames?: {
    groomName?: string;
    brideName?: string;
    familyName?: string;
  };
}

export interface DistinctVocalConceptPlan {
  variant: PreviewVariant;
  conceptTitleAr: string;
  conceptTitleEn: string;
  melodyDirectionAr: string;
  performanceDirectionAr: string;
  arrangementDirectionAr: string;
  direction: VariantMusicalDirection;
}

/**
 * 2. VocalMusicGenerationService
 * Core Full Song Generation orchestrator for all 3 Studios (Shaylat, Arabic Songs, Zaffat).
 *
 * Non-negotiable architectural invariants:
 * 1. Produces 3 GENUINELY DISTINCT concepts (A, B, C) differing in melodic contour,
 *    vocal performance/emotion, and musical arrangement — NEVER mere volume or BPM tweaks.
 * 2. STRICTLY classifies every output as `true_melodic_singing` | `spoken_poetry_tts` | `instrumental_only`.
 * 3. NEVER silently falls back to TTS/Voice-Over and pretends it is real AI singing.
 * 4. NEVER executes paid provider calls when provider paid gate is closed or `dryRunPlanOnly` is true.
 */
export class VocalMusicGenerationService {
  /**
   * Builds 3 genuinely distinct Full-Song vocal & musical concept blueprints (A, B, C).
   */
  buildThreeDistinctConcepts(input: {
    studioType: StudioType;
    subGenre: string;
    dialect: string;
    regionalStyle: string;
    maqam: string;
    mood: string;
    bpm: number;
    voiceDescriptorEn: string;
    instrumentalOnly?: boolean;
  }): DistinctVocalConceptPlan[] {
    const studio = getStudioDefinition(input.studioType);
    const sub = getSubGenreDefinition(input.studioType, input.subGenre);
    const styleDef = SAUDI_GULF_STYLES[input.regionalStyle] || SAUDI_GULF_STYLES.najdi;
    const maqamEn = MAQAM_PROMPTS_EN[input.maqam] || MAQAM_PROMPTS_EN.bayati;
    const moodEn = MOOD_PROMPTS_EN[input.mood] || MOOD_PROMPTS_EN.luxurious;
    const baseBpm = Math.max(68, Math.min(148, Math.round(input.bpm || sub.defaultBpm)));

    const commonHeader = `${studio.nameEn} (${sub.nameEn}). Cultural anchor: ${sub.promptCueEn}. Dialect: ${input.dialect}. Scale: ${maqamEn}. Core mood: ${moodEn}.`;

    const conceptA: DistinctVocalConceptPlan = {
      variant: 'A',
      conceptTitleAr: 'التصور أ — لحن أصيل وتوزيع تراثي حيّ',
      conceptTitleEn: 'Concept A — Authentic Heritage Melody & Organic Arrangement',
      melodyDirectionAr: `خط لحني أصيل متماسك على مقام (${input.maqam}) مع عُرَب خليجية وقورة وقرار دافئ في اللازمة.`,
      performanceDirectionAr: 'أداء غنائي متزن ومتمكّن يبرز وضوح مخارج الحروف وتنفساً طبيعياً بين الشطرين.',
      arrangementDirectionAr: `توزيع عضوي حيّ يرتكز على العود والدفوف والطار وصفقة متناغمة بسرعة ${baseBpm} BPM.`,
      direction: {
        variant: 'A',
        labelAr: `التصور أ — ${sub.nameAr} (لحن أصيل وتوزيع حيّ)`,
        labelEn: `Concept A — Authentic Heritage ${sub.nameEn}`,
        styleDescriptionAr: `لحن أصيل على مقام (${input.maqam}) بسرعة ${baseBpm} BPM بتوزيع عود وإيقاعات تراثية حية وأداء غنائي متزن.`,
        styleDescriptionEn: `Authentic ${sub.nameEn} melodic contour in Maqam ${input.maqam} at ${baseBpm} BPM with organic Oud & frame drums.`,
        targetBpm: baseBpm,
        targetMaqam: input.maqam,
        targetRegionalStyle: input.regionalStyle,
        providerPromptEn: [
          commonHeader,
          `MELODIC CONTOUR (Concept A): Traditional anchored Arabic melodic phrasing centered on the tonic and dominant of ${maqamEn}, stately lyrical cadences, memorable singable refrain.`,
          `VOCAL PERFORMANCE: ${input.instrumentalOnly ? 'Pure instrumental — zero vocals.' : `${input.voiceDescriptorEn}, poised authoritative delivery, intimate warm room presence, crisp poetic diction.`}`,
          `ARRANGEMENT: Organic live acoustic Gulf ensemble (${INSTRUMENT_PROMPTS_EN.oud}, ${INSTRUMENT_PROMPTS_EN.daf}, ${INSTRUMENT_PROMPTS_EN.claps}, subtle acoustic bass), natural Majlis acoustic depth at ${baseBpm} BPM.`,
        ].join(' '),
      },
    };

    const bpmB = Math.max(70, Math.min(146, baseBpm + 3));
    const conceptB: DistinctVocalConceptPlan = {
      variant: 'B',
      conceptTitleAr: 'التصور ب — لحن استوديوي حديث وتوزيع أوركسترالي ناعم',
      conceptTitleEn: 'Concept B — Modern Riyadh Studio Melody & Lush Strings',
      melodyDirectionAr: `بناء لحني معاصر متدرّج يبدأ بهدوء في المقدمة والكوبليه ثم يصعد لنغمة واسعة ومشرقة في اللازمة.`,
      performanceDirectionAr: 'أداء عاطفي سلس ومتدفق بديناميكية عالية وتعبير وجداني عميق في القفلات.',
      arrangementDirectionAr: `توزيع استوديوي فاخر يدمج الوتريات الشرقية والبيس العميق والإيقاع الخليجي المعاصر بسرعة ${bpmB} BPM.`,
      direction: {
        variant: 'B',
        labelAr: `التصور ب — ${sub.nameAr} (استوديوي حديث ووتريات)`,
        labelEn: `Concept B — Modern Studio ${sub.nameEn}`,
        styleDescriptionAr: `لحن معاصر متدرج على مقام (${input.maqam}) بسرعة ${bpmB} BPM مع وتريات فاخرة وبيس دافئ وأداء عاطفي مصقول.`,
        styleDescriptionEn: `Contemporary Riyadh studio melody in Maqam ${input.maqam} at ${bpmB} BPM with plush orchestral strings and dynamic vocal arc.`,
        targetBpm: bpmB,
        targetMaqam: input.maqam,
        targetRegionalStyle: input.regionalStyle,
        providerPromptEn: [
          commonHeader,
          `MELODIC CONTOUR (Concept B): Flowing modern commercial melody with restrained intimate verses rising into an expansive, soaring emotional chorus hook with rich harmonic counterpoint.`,
          `VOCAL PERFORMANCE: ${input.instrumentalOnly ? 'Pure instrumental — zero vocals.' : `${input.voiceDescriptorEn}, silky expressive studio vocal delivery with tender breath dynamics, nuanced Arabic melisma, and glossy modern mix presence.`}`,
          `ARRANGEMENT: High-budget Riyadh commercial studio mix (${INSTRUMENT_PROMPTS_EN.strings}, ${INSTRUMENT_PROMPTS_EN.bass}, ${INSTRUMENT_PROMPTS_EN.gulf_rhythms}, delicate acoustic Oud & atmospheric pads), wide stereo soundstage at ${bpmB} BPM.`,
        ].join(' '),
      },
    };

    const bpmC = Math.max(74, Math.min(152, baseBpm + 8));
    const conceptC: DistinctVocalConceptPlan = {
      variant: 'C',
      conceptTitleAr: 'التصور ج — لحن احتفالي سينمائي عالي الطاقة والذروة',
      conceptTitleEn: 'Concept C — Grand Anthemic / Ceremonial High-Energy Concept',
      melodyDirectionAr: `لحن ذروي تصاعدي بجمل قصيرة خاطفة وردّات متوهجة تمنح العمل حضوراً مسرحياً واحتفالياً.`,
      performanceDirectionAr: 'أداء غنائي جريء مرتفع الطاقة مع تناغمات خلفية غنية وانفعال احتفالي واضح.',
      arrangementDirectionAr: `توزيع سينمائي عريض مع طبول خليجية بارزة وتصاعدات أوركسترالية ونهاية مهيبة بسرعة ${bpmC} BPM.`,
      direction: {
        variant: 'C',
        labelAr: `التصور ج — ${sub.nameAr} (سينمائي احتفالي متصاعد)`,
        labelEn: `Concept C — Anthemic Ceremonial ${sub.nameEn}`,
        styleDescriptionAr: `لحن تصاعدي قوي على مقام (${input.maqam}) بسرعة ${bpmC} BPM بتوزيع سينمائي بارز وحضور صوتي متوهج.`,
        styleDescriptionEn: `Anthemic high-energy ceremonial concept in Maqam ${input.maqam} at ${bpmC} BPM with grand risers, bold percussion, and soaring chorus.`,
        targetBpm: bpmC,
        targetMaqam: input.maqam,
        targetRegionalStyle: input.regionalStyle,
        providerPromptEn: [
          commonHeader,
          `MELODIC CONTOUR (Concept C): Bold anthemic melodic architecture with dramatic introductory tension, punchy syncopated vocal hooks, octave chorus lift, and triumphant resolved finale.`,
          `VOCAL PERFORMANCE: ${input.instrumentalOnly ? 'Pure instrumental — zero vocals.' : `${input.voiceDescriptorEn}, passionate arena-grade vocal projection with subtle tasteful Gulf vocal harmonies on the chorus climax.`}`,
          `ARRANGEMENT: Grand ceremonial & cinematic Gulf production (${INSTRUMENT_PROMPTS_EN.cinematic_layers}, ${INSTRUMENT_PROMPTS_EN.drums}, ${INSTRUMENT_PROMPTS_EN.traditional_percussion}, bold strings & deep sub-pulse), festive high-impact master at ${bpmC} BPM.`,
        ].join(' '),
      },
    };

    return [conceptA, conceptB, conceptC];
  }

  /**
   * Validates any adapter output to enforce strict honesty:
   * A non-singing adapter (TTS / DSP) can NEVER claim `true_melodic_singing`.
   */
  enforceStrictClassification(
    adapter: MusicProviderAdapter,
    output: {
      isTrueSinging: boolean;
      hasArtistVocal: boolean;
      generationMode: 'instrumental_preview' | 'spoken_poetry_with_music' | 'rhythmic_spoken_poetry' | 'melodic_singing';
    }
  ): { isTrueSinging: boolean; canonicalClassification: CanonicalVocalClassification } {
    const adapterSupportsTrueSinging = adapter.getCapabilities().supportsTrueMelodicSinging;
    const honestTrueSinging = Boolean(
      adapterSupportsTrueSinging &&
        output.isTrueSinging &&
        output.hasArtistVocal &&
        output.generationMode === 'melodic_singing'
    );
    const canonicalClassification = classifyGenerationMode(
      honestTrueSinging ? 'melodic_singing' : output.generationMode,
      honestTrueSinging,
      output.hasArtistVocal
    );
    return { isTrueSinging: honestTrueSinging, canonicalClassification };
  }

  /**
   * Orchestrates a Full Song Production Job across 3 distinct concepts.
   *
   * CRITICAL SAFETY RULE:
   * - If NO paid Full Song provider (Lyria 4 / Lyria 3.5 / ElevenLabs) is approved & configured,
   *   OR if `dryRunPlanOnly` is true:
   *   Returns an honest `awaiting_paid_activation` job blueprint with the 3 distinct concepts,
   *   preserved lyrics, voice profile, and exact cost estimate — making ZERO paid API calls
   *   and NEVER silently substituting TTS voice-over as singing!
   */
  async startVocalProductionJob(req: VocalProductionRequest): Promise<{
    job: ProductionJobRecord;
    costEstimate: ReturnType<typeof costEstimationService.estimateGeneration>;
    paidCallExecuted: boolean;
  }> {
    const cleanLyrics = req.lyrics.replace(/\r\n/g, '\n').trim();
    if (!cleanLyrics && !req.instrumentalOnly) {
      throw new AudioGenerationError(
        'VOCAL_STEM_MISSING',
        'يرجى إدخال كلمات العمل العربي قبل توليد التصورات الغنائية.',
        false
      );
    }

    const preferredProviderId = req.preferredProviderId || 'google_lyria_4';
    const selectedAdapter =
      (preferredProviderId ? getProviderAdapter(preferredProviderId) : null) ||
      resolveConfiguredTrueSingingAdapter() ||
      getProviderAdapter('google_lyria_4')!;

    if (!selectedAdapter.getCapabilities().supportsTrueMelodicSinging && !req.instrumentalOnly) {
      throw new AudioGenerationError(
        'UNSUPPORTED_OPERATION',
        `مزود ${selectedAdapter.name} لا ينتج غناءً حقيقياً (يُصنّف كإلقاء TTS فقط). يرجى اختيار Google Lyria 4 أو Lyria 3.5 أو ElevenLabs Music.`,
        false
      );
    }

    const voiceCheck = voiceProfileService.resolveForGeneration(
      req.voiceProfileId,
      selectedAdapter.id
    );
    if (!voiceCheck.ok) {
      throw new AudioGenerationError(voiceCheck.code, voiceCheck.error, false);
    }

    const structuredLyrics = await analyzeAndStructureArabicLyrics({
      lyrics: cleanLyrics || 'توزيع موسيقي خليجي آلي',
      dialect: req.dialect,
      category: req.subGenre,
    });
    const formattedLyrics = songStructureService.formatForProvider(
      structuredLyrics,
      Boolean(req.useApprovedTashkeel),
      selectedAdapter.id
    );

    const voiceDescriptorEn =
      selectedAdapter.id === 'google_lyria_4'
        ? voiceCheck.profile.providerVoiceMapping.google_lyria_4.promptDescriptorEn
        : selectedAdapter.id === 'elevenlabs_music'
        ? voiceCheck.profile.providerVoiceMapping.elevenlabs_music.promptDescriptorEn
        : voiceCheck.profile.providerVoiceMapping.google_lyria_3.promptDescriptorEn;

    const conceptPlans = this.buildThreeDistinctConcepts({
      studioType: req.studioType,
      subGenre: req.subGenre,
      dialect: req.dialect,
      regionalStyle: req.regionalStyle,
      maqam: req.maqam,
      mood: req.mood,
      bpm: req.bpm,
      voiceDescriptorEn,
      instrumentalOnly: req.instrumentalOnly,
    });

    const costEstimate = costEstimationService.estimateGeneration({
      providerId: selectedAdapter.id,
      conceptCount: 3,
      durationSec: req.durationSec,
      requireTrueSinging: !req.instrumentalOnly,
    });

    const requestedMode = req.instrumentalOnly ? 'instrumental_only' : 'true_melodic_singing';

    // DRY-RUN OR PAID-APPROVAL GATE: Zero paid calls until explicitly enabled & approved!
    if (req.dryRunPlanOnly || !selectedAdapter.isConfigured()) {
      const gatedConcepts: ProductionConceptRecord[] = conceptPlans.map((c) => ({
        variant: c.variant,
        conceptTitleAr: c.conceptTitleAr,
        conceptTitleEn: c.conceptTitleEn,
        melodyDirectionAr: c.melodyDirectionAr,
        performanceDirectionAr: c.performanceDirectionAr,
        arrangementDirectionAr: c.arrangementDirectionAr,
        targetBpm: c.direction.targetBpm,
        targetMaqam: c.direction.targetMaqam,
        providerPromptEn: c.direction.providerPromptEn,
        status: 'awaiting_paid_activation',
        isTrueSinging: false,
        generationMode: req.instrumentalOnly ? 'instrumental_preview' : 'melodic_singing',
        canonicalClassification: requestedMode,
        durationSec: req.durationSec,
        estimatedCostUsd: costEstimate.unitCostUsd,
        errorMessage:
          'بوابة التوليد المدفوع مغلقة — جاهز للتنفيذ الفعلي فور ربط المفتاح المدفوع وتفعيل الموافقة على الخادم.',
      }));

      const job = generationJobService.createJob({
        ownerId: req.ownerId,
        projectId: req.projectId,
        studioType: req.studioType,
        subGenre: req.subGenre,
        title: req.title,
        providerId: selectedAdapter.id,
        providerName: selectedAdapter.name,
        requestedMode,
        actualClassification: requestedMode,
        isTrueSinging: false, // Honest: no paid singing audio was generated yet
        voiceProfileId: voiceCheck.profile.voiceId,
        dialect: req.dialect,
        maqam: req.maqam,
        bpm: req.bpm,
        durationSec: req.durationSec,
        lyricsSnapshot: cleanLyrics,
        status: 'awaiting_paid_activation',
        concepts: gatedConcepts,
        versions: [
          {
            versionId: 'ver_0_blueprint',
            labelAr: 'مخطط التصورات الثلاثة (جاهز للتفعيل المدفوع)',
            createdAt: new Date().toISOString(),
            providerId: selectedAdapter.id,
            operation: 'initial_generation',
            canonicalClassification: requestedMode,
            isTrueSinging: false,
            notesAr:
              'تم تجهيز 3 تصورات غنائية متمايزة فعلياً وحفظ كلمات المستخدم كاملة بدون أي استدعاء مدفوع.',
          },
        ],
        estimatedCostUsd: costEstimate.totalEstimatedUsd,
        actualCostUsd: 0,
        errorCode: 'PAID_APPROVAL_REQUIRED',
        errorMessage: `محرك الغناء الحقيقي (${selectedAdapter.name}) جاهز للربط لكنه مغلق ببوابة الموافقة المدفوعة (لم يُستدعَ أي API مدفوع ولم يُستبدل بـ TTS).`,
      });

      return { job, costEstimate, paidCallExecuted: false };
    }

    // LIVE EXECUTION PATH (ONLY reachable when user explicitly enables paid env flags + API key!)
    const initialConcepts: ProductionConceptRecord[] = conceptPlans.map((c) => ({
      variant: c.variant,
      conceptTitleAr: c.conceptTitleAr,
      conceptTitleEn: c.conceptTitleEn,
      melodyDirectionAr: c.melodyDirectionAr,
      performanceDirectionAr: c.performanceDirectionAr,
      arrangementDirectionAr: c.arrangementDirectionAr,
      targetBpm: c.direction.targetBpm,
      targetMaqam: c.direction.targetMaqam,
      providerPromptEn: c.direction.providerPromptEn,
      status: 'processing',
      isTrueSinging: false,
      generationMode: req.instrumentalOnly ? 'instrumental_preview' : 'melodic_singing',
      canonicalClassification: requestedMode,
      estimatedCostUsd: costEstimate.unitCostUsd,
    }));

    const job = generationJobService.createJob({
      ownerId: req.ownerId,
      projectId: req.projectId,
      studioType: req.studioType,
      subGenre: req.subGenre,
      title: req.title,
      providerId: selectedAdapter.id,
      providerName: selectedAdapter.name,
      requestedMode,
      actualClassification: requestedMode,
      isTrueSinging: false,
      voiceProfileId: voiceCheck.profile.voiceId,
      dialect: req.dialect,
      maqam: req.maqam,
      bpm: req.bpm,
      durationSec: req.durationSec,
      lyricsSnapshot: cleanLyrics,
      status: 'processing',
      concepts: initialConcepts,
      versions: [],
      estimatedCostUsd: costEstimate.totalEstimatedUsd,
      actualCostUsd: 0,
    });

    const controller = generationJobService.registerAbortController(job.jobId);
    const params: ShaylaGenerationParams = {
      projectId: req.projectId,
      userId: req.ownerId,
      title: req.title,
      lyrics: cleanLyrics,
      category: req.subGenre,
      regionalStyle: req.regionalStyle,
      maqam: req.maqam,
      mood: req.mood,
      tempo: 'custom',
      bpm: req.bpm,
      instruments: [],
      vocalProfileId: voiceCheck.profile.voiceId,
      vocalGender: voiceCheck.profile.gender,
      vocalTone: voiceCheck.profile.vocalRange,
      vocalIntensity: 80,
      singingStyle: req.subGenre,
      ornamentation: 'medium',
      dialect: req.dialect,
      performanceType: voiceCheck.profile.gender === 'ensemble' ? 'group' : 'solo',
      instrumentalOnly: req.instrumentalOnly,
      production: {
        durationSec: req.durationSec,
        introLengthSec: 8,
        instrumentalIntro: true,
        vocalEntrance: 'gradual',
        chorusRepetition: 2,
        outroStyle: 'natural',
        reverb: 42,
        echo: 22,
        vocalBalance: 82,
        quality: 'studio',
        stereoWidth: 80,
      },
    };

    let totalActualCost = 0;
    let readyCount = 0;
    const finalConcepts: ProductionConceptRecord[] = [];

    try {
      for (const plan of conceptPlans) {
        if (controller.signal.aborted) {
          throw new AudioGenerationError('GENERATION_CANCELLED', 'تم إلغاء التوليد.', false);
        }
        try {
          const out = await selectedAdapter.generateSinglePreview({
            jobId: job.jobId,
            variant: plan.variant,
            studioType: req.studioType,
            subGenre: req.subGenre,
            params,
            direction: plan.direction,
            structuredLyrics,
            formattedLyrics,
            durationSec: req.durationSec,
            preferredFormat: req.preferredFormat,
            signal: controller.signal,
          });

          const verified = this.enforceStrictClassification(selectedAdapter, out);
          const stored = await savePrivateAudioAsset({
            ownerId: req.ownerId,
            projectId: req.projectId,
            jobId: job.jobId,
            variant: plan.variant,
            kind: 'preview',
            providerId: selectedAdapter.id,
            mimeType: out.mimeType,
            extension: out.extension,
            durationSec: out.durationSec,
            buffer: out.buffer,
          });
          const audioUrl = `/api/music/assets/${stored.assetId}`;

          totalActualCost += out.estimatedCostUsd;
          readyCount += 1;

          finalConcepts.push({
            variant: plan.variant,
            conceptTitleAr: plan.conceptTitleAr,
            conceptTitleEn: plan.conceptTitleEn,
            melodyDirectionAr: plan.melodyDirectionAr,
            performanceDirectionAr: plan.performanceDirectionAr,
            arrangementDirectionAr: plan.arrangementDirectionAr,
            targetBpm: plan.direction.targetBpm,
            targetMaqam: plan.direction.targetMaqam,
            providerPromptEn: plan.direction.providerPromptEn,
            status: 'ready',
            isTrueSinging: verified.isTrueSinging,
            generationMode: out.generationMode,
            canonicalClassification: verified.canonicalClassification,
            providerInteractionId: out.providerInteractionId,
            audioUrl,
            assetId: stored.assetId,
            durationSec: out.durationSec,
            estimatedCostUsd: out.estimatedCostUsd,
          });
        } catch (variantErr: unknown) {
          const msg = variantErr instanceof Error ? variantErr.message : String(variantErr);
          finalConcepts.push({
            variant: plan.variant,
            conceptTitleAr: plan.conceptTitleAr,
            conceptTitleEn: plan.conceptTitleEn,
            melodyDirectionAr: plan.melodyDirectionAr,
            performanceDirectionAr: plan.performanceDirectionAr,
            arrangementDirectionAr: plan.arrangementDirectionAr,
            targetBpm: plan.direction.targetBpm,
            targetMaqam: plan.direction.targetMaqam,
            providerPromptEn: plan.direction.providerPromptEn,
            status: 'failed',
            isTrueSinging: false,
            generationMode: req.instrumentalOnly ? 'instrumental_preview' : 'melodic_singing',
            canonicalClassification: requestedMode,
            estimatedCostUsd: 0,
            errorMessage: msg,
          });
        }
      }

      const finalStatus =
        readyCount === 3 ? 'completed' : readyCount > 0 ? 'partial_failed' : 'failed';
      const anyTrueSinging = finalConcepts.some((c) => c.status === 'ready' && c.isTrueSinging);

      const updated = generationJobService.updateJob(job.jobId, {
        status: finalStatus,
        concepts: finalConcepts,
        isTrueSinging: anyTrueSinging,
        actualClassification: anyTrueSinging
          ? 'true_melodic_singing'
          : req.instrumentalOnly
          ? 'instrumental_only'
          : 'spoken_poetry_tts',
        actualCostUsd: Number(totalActualCost.toFixed(4)),
      })!;

      if (readyCount > 0) {
        generationJobService.appendVersion(job.jobId, {
          labelAr: `الإصدار الأول — ${readyCount}/3 تصورات غنائية`,
          providerId: selectedAdapter.id,
          operation: 'initial_generation',
          canonicalClassification: updated.actualClassification,
          isTrueSinging: updated.isTrueSinging,
          providerInteractionId: finalConcepts.find((c) => c.providerInteractionId)?.providerInteractionId,
          assetId: finalConcepts.find((c) => c.assetId)?.assetId,
          notesAr: `تم توليد ${readyCount} تصورات غنائية متمايزة عبر ${selectedAdapter.name}.`,
        });
      }

      return {
        job: generationJobService.getJob(job.jobId)!,
        costEstimate,
        paidCallExecuted: true,
      };
    } finally {
      generationJobService.clearAbortController(job.jobId);
    }
  }
}

export const vocalMusicGenerationService = new VocalMusicGenerationService();
