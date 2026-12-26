import { composeIntelligentLyriaPrompt } from './IntelligentMusicPromptComposer';
import { lyriaProviderAdapter } from './LyriaProviderAdapter';
import { musicGenerationManager } from './MusicGenerationManager';
import { mergeAndValidatePreferences } from './MusicPreferenceManager';
import {
  LyriaModelId,
  MusicalStyleId,
  PreparedRevisionPlan,
  PreviewSlotNumber,
  ProducerSpec,
  RevisionActionId,
  RevisionPlanResult,
  VocalCharacterId,
} from './types';

export interface RevisionActionMeta {
  id: RevisionActionId;
  labelAr: string;
  shortHintAr: string;
  supportsLyria4MultiTurn: boolean;
  isPrimaryPostListen: boolean;
}

export const REVISION_ACTIONS: RevisionActionMeta[] = [
  {
    id: 'more_energy',
    labelAr: 'أريدها أكثر حماساً',
    shortHintAr: 'رفع الطاقة الإيقاعية وحرارة الأداء واللازمة',
    supportsLyria4MultiTurn: true,
    isPrimaryPostListen: true,
  },
  {
    id: 'stronger_voice',
    labelAr: 'أريد صوتاً أقوى',
    shortHintAr: 'تقوية حضور الصوت الجهوري الجهور وبروز الأداء',
    supportsLyria4MultiTurn: false,
    isPrimaryPostListen: true,
  },
  {
    id: 'faster_tempo',
    labelAr: 'أريد إيقاعاً أسرع',
    shortHintAr: 'زيادة سرعة النبض (BPM) ضمن حدود اللون',
    supportsLyria4MultiTurn: false,
    isPrimaryPostListen: true,
  },
  {
    id: 'slower_tempo',
    labelAr: 'أريد إيقاعاً أهدأ',
    shortHintAr: 'تهدئة السرعة ومنح الأبيات وقاراً ومساحة أكبر',
    supportsLyria4MultiTurn: false,
    isPrimaryPostListen: true,
  },
  {
    id: 'lighter_arrangement',
    labelAr: 'أريد توزيعاً أبسط',
    shortHintAr: 'تقليل كثافة الآلات وإبراز المساحة الصوتية',
    supportsLyria4MultiTurn: true,
    isPrimaryPostListen: true,
  },
  {
    id: 'clearer_vocals',
    labelAr: 'أريد وضوحاً أكبر للكلمات',
    shortHintAr: 'تقديم صوت المغني للأمام لوضوح تام لمخارج الحروف',
    supportsLyria4MultiTurn: true,
    isPrimaryPostListen: true,
  },
  {
    id: 'change_musical_style',
    labelAr: 'أريد تغيير اللون الموسيقي',
    shortHintAr: 'الانتقال إلى لون سعودي أو خليجي آخر مع حفظ الكلمات',
    supportsLyria4MultiTurn: false,
    isPrimaryPostListen: true,
  },
  {
    id: 'regenerate',
    labelAr: 'أريد إعادة الإنتاج',
    shortHintAr: 'توليد نسخة جديدة كاملة بنفس الهوية والكلمات',
    supportsLyria4MultiTurn: false,
    isPrimaryPostListen: true,
  },
  {
    id: 'change_voice',
    labelAr: 'تغيير طبيعة الصوت',
    shortHintAr: 'تبديل خامة الصوت الغنائي دون المساس بالكلمات',
    supportsLyria4MultiTurn: false,
    isPrimaryPostListen: false,
  },
  {
    id: 'stronger_drums',
    labelAr: 'تقوية الطبول والإيقاع',
    shortHintAr: 'إبراز الزير والدفوف والضربات الإيقاعية',
    supportsLyria4MultiTurn: true,
    isPrimaryPostListen: false,
  },
  {
    id: 'edit_chorus',
    labelAr: 'تعديل اللازمة',
    shortHintAr: 'تطوير لحن أو قوة اللازمة المتكررة',
    supportsLyria4MultiTurn: true,
    isPrimaryPostListen: false,
  },
  {
    id: 'change_intro',
    labelAr: 'تغيير المقدمة',
    shortHintAr: 'إعادة تصميم الدخول الموسيقي للمقدمة',
    supportsLyria4MultiTurn: true,
    isPrimaryPostListen: false,
  },
  {
    id: 'change_outro',
    labelAr: 'تغيير الخاتمة',
    shortHintAr: 'تصميم خاتمة جديدة أكثر فخامة أو هدوءاً',
    supportsLyria4MultiTurn: true,
    isPrimaryPostListen: false,
  },
];

function cycleVoiceCharacter(current?: VocalCharacterId): VocalCharacterId {
  const order: VocalCharacterId[] = [
    'male_booming',
    'male_folk_strong',
    'male_warm',
    'female_expressive',
  ];
  const idx = current ? order.indexOf(current) : -1;
  return order[(idx + 1) % order.length];
}

function cycleMusicalStyle(current?: MusicalStyleId): MusicalStyleId {
  const order: MusicalStyleId[] = [
    'najdi_authentic',
    'janoubi_asiri',
    'hijazi',
    'samri',
    'khaleeji_modern',
    'ardah_najdiya',
    'ardah_janoubiya',
    'heritage_modern_fusion',
  ];
  const idx = current ? order.indexOf(current) : -1;
  return order[(idx + 1) % order.length];
}

export interface PrepareRevisionInput {
  currentSpec: ProducerSpec;
  actionId: RevisionActionId;
  customNoteAr?: string;
  targetMusicalStyle?: MusicalStyleId;
  nextVersionNumber: number;
  targetModel?: LyriaModelId;
  previousInteractionId?: string;
  mockTestMode?: boolean;
}

/**
 * MusicRevisionManager:
 * Supports a safe 2-step post-listen revision flow:
 *  1) `prepareRevision(...)` builds the updated spec + new 13-part PromptVersion (v2/v3...)
 *     and explains honestly whether Lyria 4 multi-turn edit or full regeneration applies —
 *     WITHOUT spending credits or starting generation.
 *  2) `applyRevision(...)` executes ONLY after explicit `userApproved: true` confirmation,
 *     preserving all previous preview slots side-by-side.
 */
export class MusicRevisionManager {
  async prepareRevision(input: PrepareRevisionInput): Promise<PreparedRevisionPlan> {
    const modelId: LyriaModelId = input.targetModel || 'lyria-4';
    const meta = REVISION_ACTIONS.find((a) => a.id === input.actionId) || REVISION_ACTIONS[0];
    const modelCap = lyriaProviderAdapter.getModelCapability(modelId);
    const customNote = (input.customNoteAr || '').trim();

    const patch: Partial<ProducerSpec> = {};
    let editInstructionEn = '';

    switch (input.actionId) {
      case 'regenerate':
        editInstructionEn =
          'Generate a fresh full-song musical take preserving the exact Arabic lyrics and authentic regional Gulf identity while exploring a newly inspired melodic hook.';
        break;
      case 'more_energy':
        patch.rhythmEnergy =
          input.currentSpec.rhythmEnergy === 'energetic' ? 'high_energy' : 'energetic';
        patch.bpmTarget = Math.min(138, (input.currentSpec.bpmTarget || 100) + 6);
        editInstructionEn =
          'Lift the overall energy, chorus intensity, and percussive drive while keeping the exact same vocalist timbre and authentic regional identity.';
        break;
      case 'stronger_voice':
        patch.vocalCharacter =
          input.currentSpec.vocalCharacter === 'male_booming'
            ? 'male_folk_strong'
            : 'male_booming';
        patch.vocalClarity = 'studio_front';
        editInstructionEn =
          'Deliver a noticeably stronger, more commanding, resonant Arabic lead vocal with powerful chest projection and studio-front presence while preserving the exact approved Arabic lyrics.';
        break;
      case 'faster_tempo':
        patch.bpmTarget = Math.min(138, (input.currentSpec.bpmTarget || 100) + 10);
        if (input.currentSpec.rhythmEnergy === 'calm_romantic') patch.rhythmEnergy = 'medium_balanced';
        else if (input.currentSpec.rhythmEnergy === 'medium_balanced') patch.rhythmEnergy = 'energetic';
        editInstructionEn = `Increase tempo smoothly to approximately ${patch.bpmTarget} BPM for a tighter, livelier pulse without losing Arabic lyric clarity.`;
        break;
      case 'slower_tempo':
        patch.bpmTarget = Math.max(68, (input.currentSpec.bpmTarget || 100) - 10);
        if (input.currentSpec.rhythmEnergy === 'high_energy') patch.rhythmEnergy = 'energetic';
        else if (input.currentSpec.rhythmEnergy === 'energetic') patch.rhythmEnergy = 'medium_balanced';
        editInstructionEn = `Slow the tempo gently to approximately ${patch.bpmTarget} BPM to give the Arabic poetry more dignity, space, and emotional weight.`;
        break;
      case 'change_musical_style': {
        const nextStyle =
          input.targetMusicalStyle || cycleMusicalStyle(input.currentSpec.musicalStyle);
        patch.musicalStyle = nextStyle;
        editInstructionEn = `Re-arrange and perform the exact approved Arabic lyrics in the newly selected Saudi/Gulf regional musical identity (${nextStyle}) with authentic percussion, phrasing, and groove.`;
        break;
      }
      case 'change_voice':
        patch.vocalCharacter = cycleVoiceCharacter(input.currentSpec.vocalCharacter);
        editInstructionEn =
          'Perform the full track with the newly selected original vocal character while keeping the exact Arabic lyrics and Gulf musical identity intact.';
        break;
      case 'stronger_drums':
        patch.includedInstruments = [
          ...(input.currentSpec.includedInstruments || []),
          'الطبول والدفوف الإيقاعية القوية',
        ];
        editInstructionEn =
          'Strengthen the traditional drums, Al-Zeer/Daf transient punch, and rhythmic percussion presence in the mix while keeping the vocals clear and locked to the beat.';
        break;
      case 'lighter_arrangement':
        patch.arrangement =
          input.currentSpec.arrangement === 'khaleeji_modern_full'
            ? 'conservative_heritage'
            : 'drums_daf_only';
        editInstructionEn =
          'Thin out dense backing layers for a cleaner, more spacious acoustic arrangement where the Arabic voice breathes prominently.';
        break;
      case 'clearer_vocals':
        patch.vocalClarity = 'studio_front';
        editInstructionEn =
          'Bring the lead Arabic vocals forward in the studio mix with crisp diction, subtle de-essing, and clean mid-range separation so every Arabic word is effortlessly clear.';
        break;
      case 'edit_chorus':
        patch.chorusEmphasis = customNote
          ? `تعديل اللازمة: ${customNote}`
          : 'لازمة أقوى وأكثر بروزاً مع ردّات جماعية متماسكة';
        editInstructionEn = `Rework the chorus sections to make the melodic hook more memorable and impactful${
          customNote ? ` (${customNote})` : ''
        } while preserving the exact same singer identity.`;
        break;
      case 'change_intro':
        patch.introStyle = customNote
          ? `مقدمة معدّلة: ${customNote}`
          : 'مقدمة إيقاعية متدرجة ومهيبة تمهّد لدخول الغناء بقوة';
        editInstructionEn = `Redesign the opening intro section before the first verse${
          customNote ? ` (${customNote})` : ' with a grand atmospheric Gulf opening'
        } while keeping the rest of the track cohesive.`;
        break;
      case 'change_outro':
        patch.outroStyle = customNote
          ? `خاتمة معدّلة: ${customNote}`
          : 'خاتمة قوية ومتماسكة تختم اللازمة بنهاية إيقاعية حاسمة';
        editInstructionEn = `Redesign the closing outro section${
          customNote ? ` (${customNote})` : ' with a strong resolved ceremonial ending'
        } while preserving the vocalist and groove.`;
        break;
    }

    if (customNote) {
      patch.extraNotes = [input.currentSpec.extraNotes, `${meta.labelAr}: ${customNote}`]
        .filter(Boolean)
        .join(' | ')
        .slice(0, 600);
    }

    const { spec: updatedSpec } = mergeAndValidatePreferences(input.currentSpec, patch);

    const canMultiTurnEdit = Boolean(
      modelCap.supportsMultiTurnEditing &&
        meta.supportsLyria4MultiTurn &&
        input.previousInteractionId
    );

    const executionMode: 'lyria4_multi_turn_edit' | 'full_regeneration_new_prompt' =
      canMultiTurnEdit ? 'lyria4_multi_turn_edit' : 'full_regeneration_new_prompt';

    const capabilityExplanationAr = canMultiTurnEdit
      ? `يدعم ${modelId} تنفيذ «${meta.labelAr}» كتعديل مباشر متعدد الجولات (previous_interaction_id) مع الحفاظ على هوية الصوت والعمل.`
      : !modelCap.supportsMultiTurnEditing
      ? `النموذج ${modelId} أحادي الجولة ولا يدعم التعديل الجزئي المباشر؛ لذا تم بناء نسخة برومبت محدّثة (v${input.nextVersionNumber}) لإعادة الإنتاج بدقة.`
      : !meta.supportsLyria4MultiTurn
      ? `تعديل «${meta.labelAr}» يغيّر البنية الأساسية للعمل؛ لذا أُعدّت نسخة برومبت محدّثة (v${input.nextVersionNumber}) لإنتاج معاينة جديدة مستقلة مع الإبقاء على النسخ السابقة للمقارنة.`
      : `تم تجهيز نسخة برومبت محدّثة (v${input.nextVersionNumber}) تتضمن «${meta.labelAr}». راجع التعديل ثم اضغط اعتماد التعديل لبدء الإنتاج.`;

    // Zero external Google API calls during Mock QA or while paid Lyria gate is disabled
    const allowGeminiEnrichment = Boolean(
      !input.mockTestMode && lyriaProviderAdapter.isLiveReady()
    );

    const composedPrompt = await composeIntelligentLyriaPrompt({
      spec: updatedSpec,
      versionNumber: input.nextVersionNumber,
      targetModel: modelId,
      reasonAr: customNote ? `${meta.labelAr} — ${customNote}` : meta.labelAr,
      revisionHintEn: editInstructionEn,
      enrichWithGemini: allowGeminiEnrichment,
    });

    return {
      actionId: input.actionId,
      actionLabelAr: meta.labelAr,
      executionMode,
      supportsPartialEditOnActiveModel:
        modelCap.supportsMultiTurnEditing && meta.supportsLyria4MultiTurn,
      capabilityExplanationAr,
      editInstructionEn,
      updatedSpec,
      composedPrompt,
      requiresUserConfirmation: true,
    };
  }

  async applyRevision(input: {
    ownerId: string;
    musicRequestId: string;
    currentSpec: ProducerSpec;
    actionId: RevisionActionId;
    customNoteAr?: string;
    targetMusicalStyle?: MusicalStyleId;
    nextVersionNumber: number;
    targetModel?: LyriaModelId;
    previousInteractionId?: string;
    userApproved: boolean;
    previewSlot?: PreviewSlotNumber;
    idempotencyKey?: string;
    allowFallbackToLyria35?: boolean;
    mockTestMode?: boolean;
  }): Promise<RevisionPlanResult> {
    if (!input.userApproved) {
      throw new Error(
        'USER_APPROVAL_REQUIRED: يجب موافقة المستخدم صراحةً على التعديل قبل تشغيل إعادة الإنتاج.'
      );
    }

    const prepared = await this.prepareRevision({
      currentSpec: input.currentSpec,
      actionId: input.actionId,
      customNoteAr: input.customNoteAr,
      targetMusicalStyle: input.targetMusicalStyle,
      nextVersionNumber: input.nextVersionNumber,
      targetModel: input.targetModel,
      previousInteractionId: input.previousInteractionId,
      mockTestMode: input.mockTestMode,
    });

    const canMultiTurnEdit = prepared.executionMode === 'lyria4_multi_turn_edit';

    const genOut = await musicGenerationManager.runGeneration({
      ownerId: input.ownerId,
      musicRequestId: input.musicRequestId,
      spec: prepared.updatedSpec,
      userApproved: true,
      existingPrompt: prepared.composedPrompt,
      versionNumber: input.nextVersionNumber,
      targetModel: input.targetModel || 'lyria-4',
      reasonAr: prepared.composedPrompt.reasonAr,
      previousInteractionId: canMultiTurnEdit ? input.previousInteractionId : undefined,
      editInstructionEn: canMultiTurnEdit ? prepared.editInstructionEn : undefined,
      previewSlot: input.previewSlot,
      idempotencyKey: input.idempotencyKey,
      allowFallbackToLyria35: input.allowFallbackToLyria35,
      mockTestMode: input.mockTestMode,
    });

    return {
      actionId: prepared.actionId,
      actionLabelAr: prepared.actionLabelAr,
      executionMode: prepared.executionMode,
      supportsPartialEditOnActiveModel: prepared.supportsPartialEditOnActiveModel,
      capabilityExplanationAr: prepared.capabilityExplanationAr,
      editInstructionEn: prepared.editInstructionEn,
      updatedSpec: prepared.updatedSpec,
      composedPrompt: genOut.composedPrompt,
      job: genOut.job,
      result: genOut.result,
      preview: genOut.preview,
    };
  }
}

export const musicRevisionManager = new MusicRevisionManager();
