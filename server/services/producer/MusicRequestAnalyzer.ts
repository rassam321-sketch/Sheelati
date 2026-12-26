import {
  createStructuredJsonInteraction,
  isGeminiTextConfigured,
} from '../geminiTextClient';
import {
  determineNextStage,
  getArrangementMeta,
  getCompatibleArrangementsForStyle,
  getCompatibleEnergiesForStyle,
  getCompatibleStylesForWork,
  getMusicalStyleMeta,
  getQuickChipsForStage,
  getRhythmEnergyMeta,
  getStageProgressInfo,
  getVocalCharacterMeta,
  getVocalDeliveryMeta,
  getWorkTypeMeta,
  mergeAndValidatePreferences,
} from './MusicPreferenceManager';
import {
  ArrangementId,
  LyricsBrief,
  LyricsMode,
  MusicalStyleId,
  ProducerChatMessage,
  ProducerSpec,
  ProducerStage,
  QuickChoiceChip,
  RhythmEnergyId,
  VocalCharacterId,
  VocalDeliveryId,
  WorkTypeId,
} from './types';

export interface AnalyzedTurnResult {
  replyAr: string;
  updatedSpec: ProducerSpec;
  nextStage: ProducerStage;
  inferredLabelsAr: string[];
  warningsAr: string[];
  chips: QuickChoiceChip[];
  generatedLyricsDraft?: string;
  readyForReview: boolean;
  progressPercent: number;
  analyzerSource: 'gemini' | 'deterministic_gulf_nlu';
}

// --- Deterministic Saudi/Gulf NLU Extraction (always runs as baseline & zero-downtime fallback) ---

function extractDeterministicFromMessage(
  message: string,
  currentSpec: ProducerSpec
): {
  patch: Partial<ProducerSpec>;
  inferredLabelsAr: string[];
  wantsLyricsApproval?: boolean;
  wantsLyricsWrite?: boolean;
  wantsLyricsEnhance?: boolean;
  wantsSkipExtra?: boolean;
  looksLikePastedLyrics?: boolean;
} {
  const text = message.trim();
  const lower = text.toLowerCase();
  const patch: Partial<ProducerSpec> = {};
  const inferredLabelsAr: string[] = [];

  // Detect pasted multi-line Arabic lyrics (2+ lines or >= 60 chars with poetic structure when in lyrics stage)
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const looksLikePastedLyrics =
    (lines.length >= 2 && text.length >= 35 && !text.startsWith('أبي') && !text.startsWith('أريد')) ||
    (currentSpec.lyricsStatus !== 'approved' &&
      currentSpec.lyricsMode === 'ready' &&
      text.length >= 30 &&
      !text.includes('اكتب لي'));

  const wantsLyricsApproval =
    currentSpec.lyricsStatus === 'draft_awaiting_approval' &&
    /(أعتمد|اعتمد|ممتاز|موافق|تمام|جميل|حلو|اعتمدها|أعتمدها|نعم|ايه|أكمل)/.test(text);

  const wantsSkipExtra =
    /(تجاوز|تخطي|تخطّي|انتقل لمراجعة|جاهز للمراجعة|كفاية|خلاص راجع)/.test(text);

  // 1. Work Type inference
  let workType: WorkTypeId | undefined;
  if (/عرض[ةه]\s*جنوب/.test(text)) workType = 'ardah_janoubiya';
  else if (/عرض[ةه]\s*نجد/.test(text)) workType = 'ardah_najdiya';
  else if (/سامري/.test(text)) workType = 'samri';
  else if (/زف[ةه]|عروس|عريس|عرسان|ملك[ةه]|خطوب[ةه]/.test(text)) workType = 'zaffa';
  else if (/أغني[ةه].*رومانس|اغني[ةه].*رومانس|رومانس/.test(text)) workType = 'song_romantic';
  else if (/شيل[ةه].*حماس/.test(text)) workType = 'shayla_energetic';
  else if (/شيل[ةه].*مدح|للمدح|مدح\s*وفخر|شيل[ةه]\s*فخر/.test(text)) workType = 'shayla_praise';
  else if (/شيل[ةه].*وطن|وطني[ةه]/.test(text)) workType = 'shayla_national';
  else if (/أغني[ةه]|اغني[ةه]/.test(text)) workType = 'song';
  else if (/شيل[ةه]/.test(text)) workType = 'shayla';
  else if (/خبيتي|مجرور|دح[ةه]|شعبي آخر/.test(text)) workType = 'folk_other';

  if (workType) {
    patch.workType = workType;
    inferredLabelsAr.push(`نوع العمل: ${getWorkTypeMeta(workType)?.labelAr}`);
  }

  // 2. Musical Style inference
  let musicalStyle: MusicalStyleId | undefined;
  if (/عرض[ةه]\s*جنوب/.test(text)) musicalStyle = 'ardah_janoubiya';
  else if (/عرض[ةه]\s*نجد/.test(text)) musicalStyle = 'ardah_najdiya';
  else if (/سامري/.test(text)) musicalStyle = 'samri';
  else if (/جنوب|عسير|عسيري|الباح[ةه]|قحطان|زهران|غامد/.test(text)) musicalStyle = 'janoubi_asiri';
  else if (/حجاز|حجازي|مك[ةه]|جد[ةه]|الطائف/.test(text)) musicalStyle = 'hijazi';
  else if (/يمن|يمني|حضرمي|عدني/.test(text)) musicalStyle = 'yemeni';
  else if (/نجد|نجدي/.test(text)) musicalStyle = 'najdi_authentic';
  else if (/مزيج.*حديث.*تراث|تراث.*حديث/.test(text)) musicalStyle = 'heritage_modern_fusion';
  else if (/خليجي\s*حديث|حديث[ةه]|عصري/.test(text)) musicalStyle = 'khaleeji_modern';
  else if (/إيقاع شعبي تقليدي|شعبي تقليدي/.test(text)) musicalStyle = 'folk_traditional';

  if (musicalStyle) {
    patch.musicalStyle = musicalStyle;
    inferredLabelsAr.push(`اللون: ${getMusicalStyleMeta(musicalStyle)?.labelAr}`);
  }

  // 3. Rhythm & Energy inference
  let rhythmEnergy: RhythmEnergyId | undefined;
  if (/شديد\s*الحماس|حماس\s*قوي|ناري|قوي جداً/.test(text)) rhythmEnergy = 'high_energy';
  else if (/حماس|حماسي/.test(text)) rhythmEnergy = 'energetic';
  else if (/فخم|مهيب|ملكي|وقور/.test(text)) rhythmEnergy = 'luxurious_majestic';
  else if (/سريع|إيقاعي|راقص/.test(text)) rhythmEnergy = 'fast_rhythmic';
  else if (/هاد[ئى]|رومانسي|ناعم|شجي|حزين/.test(text)) rhythmEnergy = 'calm_romantic';
  else if (/متوسط|متوازن/.test(text)) rhythmEnergy = 'medium_balanced';

  if (rhythmEnergy) {
    patch.rhythmEnergy = rhythmEnergy;
    inferredLabelsAr.push(`الإيقاع: ${getRhythmEnergyMeta(rhythmEnergy)?.labelAr}`);
  }

  // 4. Vocal Character & Delivery inference
  let vocalCharacter: VocalCharacterId | undefined;
  if (/نسائي|صوت\s*بنت|مغني[ةه]|أنثوي/.test(text)) vocalCharacter = 'female_expressive';
  else if (/جهوري|فخم|عميق|رخيم/.test(text)) vocalCharacter = 'male_booming';
  else if (/داف[ئى]|عذب|رومانسي/.test(text) && /صوت|غناء|رجالي/.test(text)) vocalCharacter = 'male_warm';
  else if (/شعبي\s*قوي|صوت\s*رجالي/.test(text)) vocalCharacter = 'male_folk_strong';

  if (vocalCharacter) {
    patch.vocalCharacter = vocalCharacter;
    inferredLabelsAr.push(`الصوت: ${getVocalCharacterMeta(vocalCharacter)?.labelAr}`);
  }

  let vocalDelivery: VocalDeliveryId | undefined;
  if (/ردّ?ات|مغن[ٍي]?\s*رئيسي\s*مع/.test(text)) vocalDelivery = 'lead_with_raddat';
  else if (/جماعي|كورال|صفوف|مجموع[ةه]/.test(text)) vocalDelivery = 'group_chorus';
  else if (/أداء\s*شعبي\s*تقليدي/.test(text)) vocalDelivery = 'traditional_folk_chant';
  else if (/فردي|منفرد|لوحده/.test(text)) vocalDelivery = 'solo_lead';

  if (vocalDelivery) {
    patch.vocalDelivery = vocalDelivery;
    inferredLabelsAr.push(`الأداء: ${getVocalDeliveryMeta(vocalDelivery)?.labelAr}`);
  }

  // 5. Arrangement & Included/Excluded Instruments
  let arrangement: ArrangementId | undefined;
  const excluded: string[] = [];
  const included: string[] = [];

  if (/(طبول\s*عرض[ةه]|الزير.*فقط|طبول\s*تقليدي[ةه]\s*فقط)/.test(text)) {
    arrangement = 'ardah_traditional_drums';
    excluded.push('العود', 'الآلات الوترية', 'السينث والآلات الإلكترونية');
  } else if (/(طبول\s*ودفوف\s*فقط|دفوف\s*فقط|بدون\s*موسيقى|إيقاع\s*فقط)/.test(text)) {
    arrangement = 'drums_daf_only';
    excluded.push('العود', 'الوتريات', 'الكيبورد والآلات الإلكترونية');
  } else if (/إيقاعات\s*سامري|طيران\s*السامري/.test(text)) {
    arrangement = 'samri_percussion';
  } else if (/توزيع\s*شعبي\s*كامل/.test(text)) {
    arrangement = 'full_folk_band';
  } else if (/توزيع\s*خليجي\s*حديث/.test(text)) {
    arrangement = 'khaleeji_modern_full';
  } else if (/تراثي\s*محافظ/.test(text)) {
    arrangement = 'conservative_heritage';
  }

  // Specific exclusions ("بدون عود", "منع الناي", "لا تضع وتريات")
  const instrumentMap: Array<{ regex: RegExp; ar: string }> = [
    { regex: /عود/, ar: 'العود' },
    { regex: /ناي/, ar: 'الناي' },
    { regex: /رباب[ةه]/, ar: 'الربابة' },
    { regex: /وتريات|كمان/, ar: 'الوتريات' },
    { regex: /بيانو|كيبورد|أورج/, ar: 'الكيبورد والبيانو' },
    { regex: /جيتار|غيتار/, ar: 'الجيتار' },
    { regex: /إلكترون|سينث/, ar: 'الآلات الإلكترونية' },
    { regex: /مزمار/, ar: 'المزمار' },
    { regex: /زير/, ar: 'طبل الزير' },
    { regex: /دف|دفوف|طيران/, ar: 'الدفوف والطيران' },
  ];

  const negMatch = text.match(/(?:بدون|منع|بلا|لا\s*أريد|لا\s*تضع|استبعد|أبعد)\s+([^،.\n]+)/);
  if (negMatch) {
    const negChunk = negMatch[1];
    for (const inst of instrumentMap) {
      if (inst.regex.test(negChunk)) excluded.push(inst.ar);
    }
  } else {
    for (const inst of instrumentMap) {
      if (inst.regex.test(text) && !arrangement?.includes('only')) {
        included.push(inst.ar);
      }
    }
  }

  if (arrangement) {
    patch.arrangement = arrangement;
    inferredLabelsAr.push(`التوزيع: ${getArrangementMeta(arrangement)?.labelAr}`);
  }
  if (excluded.length > 0) {
    patch.excludedInstruments = excluded;
    inferredLabelsAr.push(`آلات مستبعدة: ${Array.from(new Set(excluded)).join('، ')}`);
  }
  if (included.length > 0) {
    patch.includedInstruments = included;
  }

  // 6. Lyrics Mode & Actions
  let lyricsMode: LyricsMode | undefined;
  const wantsLyricsWrite = /(اكتب\s*لي|ألف|تأليف|أريد\s*من\s*شيلتي\s*كتاب[ةه]|اكتب\s*كلمات)/.test(text);
  const wantsLyricsEnhance = /(حس[ّ]?ن|تحسين|تطوير\s*الكلمات|ضبط\s*الوزن)/.test(text);

  if (wantsLyricsWrite) lyricsMode = 'ai_write';
  else if (wantsLyricsEnhance) lyricsMode = 'enhance';
  else if (/(لدي\s*كلمات\s*جاهز|عندي\s*كلمات|سألصق|جاهز[ةه])/.test(text)) lyricsMode = 'ready';

  if (lyricsMode) {
    patch.lyricsMode = lyricsMode;
  }

  // 7. Duration extraction
  if (/3\s*دقائق|٣\s*دقائق|ثلاث\s*دقائق|180/.test(text)) {
    patch.durationSec = 180;
    inferredLabelsAr.push('المدة: ٣ دقائق');
  } else if (/دقيقتان|دقيقتين|2\s*دقيق|120/.test(text)) {
    patch.durationSec = 120;
    inferredLabelsAr.push('المدة: دقيقتان');
  } else if (/دقيق[ةه]\s*ونصف|90\s*ثاني/.test(text)) {
    patch.durationSec = 90;
    inferredLabelsAr.push('المدة: ٩٠ ثانية');
  } else if (/دقيق[ةه]\s*واحد|60\s*ثاني/.test(text)) {
    patch.durationSec = 60;
    inferredLabelsAr.push('المدة: ٦٠ ثانية');
  }

  if (lower.includes('wav')) {
    patch.preferredFormat = 'wav';
  }

  if (wantsSkipExtra) {
    patch.skippedStages = ['extra_details'];
  }

  return {
    patch,
    inferredLabelsAr,
    wantsLyricsApproval,
    wantsLyricsWrite,
    wantsLyricsEnhance,
    wantsSkipExtra,
    looksLikePastedLyrics,
  };
}

function buildDeterministicProducerQuestion(
  nextStage: ProducerStage,
  spec: ProducerSpec,
  inferredLabelsAr: string[],
  warningsAr: string[]
): string {
  const ack =
    inferredLabelsAr.length > 0
      ? `ممتاز، فهمت من طلبك: ${inferredLabelsAr.join(' • ')}.\n`
      : '';
  const warn = warningsAr.length > 0 ? `${warningsAr.join(' ')}\n` : '';

  switch (nextStage) {
    case 'work_type':
      return `${ack}${warn}أهلاً بك في استوديو شيلتي الذكي. صف لي العمل الذي تتخيله بحرية، أو اختر نوع العمل الذي نبدأ به الآن:`;
    case 'lyrics':
      if (spec.lyricsMode === 'ai_write') {
        return `${ack}${warn}بكل سرور أكتب لك الكلمات! أخبرني باختصار عن الموضوع أو المناسبة (ومن تُهدى له إن وُجد)، واللهجة والمشاعر التي تريد إيصالها.`;
      }
      if (spec.lyricsMode === 'ready' || spec.lyricsMode === 'enhance') {
        return `${ack}${warn}تفضل بلصق كلماتك هنا مباشرة أو ارفعها عبر زر رفع ملف (TXT / Word)، وسأراجعها معك قبل الانتقال للتوزيع.`;
      }
      if (spec.lyricsStatus === 'draft_awaiting_approval') {
        return `${ack}${warn}جهّزت لك هذه الكلمات؛ هل تعتمدها كما هي أم تفضّل تعديل بيت أو تحسين القافية قبل المتابعة؟`;
      }
      return `${ack}${warn}جميل جداً! بالنسبة للكلمات: هل لديك كلمات جاهزة الآن، أم تفضّل أن أكتبها لك، أم لديك أبيات تريد تحسينها قبل الغناء؟`;
    case 'musical_style': {
      const options = getCompatibleStylesForWork(spec.workType)
        .slice(0, 4)
        .map((s) => s.labelAr)
        .join('، ');
      return `${ack}${warn}رائع! ما اللون الموسيقي الأقرب للروح التي تريدها؟ (مثل: ${options})`;
    }
    case 'rhythm_energy': {
      const options = getCompatibleEnergiesForStyle(spec.musicalStyle, spec.workType)
        .slice(0, 4)
        .map((e) => e.labelAr)
        .join('، ');
      return `${ack}${warn}كيف تحب أن يكون الإيقاع والطاقة في العمل؟ اختر ما يناسب جوّك: (${options})`;
    }
    case 'vocal_performance':
      if (!spec.vocalCharacter) {
        return `${ack}${warn}ما طبيعة الصوت الغنائي الذي تتخيله لهذا العمل؟ (صوت رجالي جهوري، دافئ، شعبي قوي، أو نسائي حيث يناسب)`;
      }
      return `${ack}${warn}وهل تفضّل الأداء الصوتي فردياً، أم جماعياً، أم مغنياً رئيسياً مع ردّات الصفوف؟`;
    case 'arrangement': {
      const arrOpts = getCompatibleArrangementsForStyle(spec.musicalStyle)
        .slice(0, 3)
        .map((a) => a.labelAr)
        .join('، ');
      return `${ack}${warn}كيف تفضّل التوزيع والآلات الموسيقية؟ (${arrOpts})، وإذا كانت هناك آلات تريد منعها تماماً أخبرني بها.`;
    }
    case 'extra_details':
      return `${ack}${warn}بقيت لمسة أخيرة اختيارية: هل تريد تحديد مدة معينة (مثلاً دقيقتان أو ٣ دقائق) أو تفاصيل للمقدمة واللازمة والردّات؟ يمكنك الضغط على «تجاوز» للانتقال مباشرة لمراجعة الطلب.`;
    case 'review':
      return `${ack}${warn}اكتملت جميع مواصفات عملك بتناغم رائع! راجع بطاقة المواصفات على اليسار واضغط «اعتماد المواصفات وابدأ الإنتاج» متى ما كنت جاهزاً.`;
    default:
      return `${ack}${warn}أخبرني بأي تعديل ترغب به وسأضبطه لك فوراً.`;
  }
}

/**
 * Generates original Arabic poetry/lyrics using Gemini (with authentic Gulf fallback),
 * returning draft lyrics for explicit user approval.
 */
export async function composeLyricsWithProducer(input: {
  spec: ProducerSpec;
  brief: LyricsBrief;
}): Promise<{ lyrics: string; titleSuggestion: string; dialectAr: string; source: 'gemini' | 'fallback' }> {
  const workLabel = getWorkTypeMeta(input.spec.workType)?.labelAr || 'شيلة سعودية';
  const styleLabel = getMusicalStyleMeta(input.spec.musicalStyle)?.labelAr || 'نجدي أصيل';
  const dialect = input.brief.dialect || input.spec.dialect || 'سعودية خليجية';
  const topic = input.brief.topic || input.brief.occasion || 'الفخر والعز والكرم';
  const emotion = input.brief.emotion || 'حماسي ومهيب';

  if (isGeminiTextConfigured()) {
    try {
      const { data } = await createStructuredJsonInteraction<{
        titleSuggestion: string;
        lyrics: string;
        dialectAr: string;
      }>({
        systemInstruction:
          'أنت شاعر سعودي وخليجي محترف تكتب كلمات شيلات وأغاني وزفات أصيلة قابلة للغناء الفعلي. اكتب أبياتاً موزونة متماسكة القافية بلهجة أصيلة دون مبالغة أو حشو، مقسّمة بوضوح إلى [المقطع الأول] و[اللازمة] و[المقطع الثاني]. لا تكتب شروحات خارج JSON.',
        prompt: JSON.stringify({
          workType: workLabel,
          musicalStyle: styleLabel,
          dialect,
          topic,
          occasion: input.brief.occasion || '',
          rhyme: input.brief.rhyme || '',
          emotion,
          customNames: input.brief.customNames || '',
        }),
        schema: {
          type: 'object',
          properties: {
            titleSuggestion: { type: 'string' },
            lyrics: { type: 'string' },
            dialectAr: { type: 'string' },
          },
          required: ['titleSuggestion', 'lyrics', 'dialectAr'],
        },
        timeoutMs: 14_000,
        thinkingLevel: 'low',
      });

      if (data.lyrics && data.lyrics.trim().length >= 20) {
        return {
          lyrics: data.lyrics.trim(),
          titleSuggestion: (data.titleSuggestion || topic).trim().slice(0, 120),
          dialectAr: (data.dialectAr || dialect).trim(),
          source: 'gemini',
        };
      }
    } catch {
      // Fall through to structured Saudi fallback poetry
    }
  }

  const namesLine = input.brief.customNames
    ? `يا مرحبا باسم ${input.brief.customNames} والعز له عنوان`
    : 'يا مرحبا بأهل الوفا والمجد له عنوان';

  const fallbackLyrics =
    input.spec.workType === 'zaffa'
      ? `[المقدمة]\nأقبلت ليلة الفرح والنور يملا المكان\n${namesLine}\n\n[اللازمة]\nباركوا للعروسين في ليلةٍ كلها سرور\nوالطيب يفوح بين الأهل بأجمل عطور\n\n[المقطع الثاني]\nخطوةٍ كلها هيبة وفرحةٍ ما تغيب\nعسى السعادة تدوم والعمر كله يطيب`
      : `[المقطع الأول]\nسلام يا دار الكرم وأهل الوفا والطيب\n${namesLine}\n\n[اللازمة]\nراية العز مرفوعة على روس القمم\nوقفتنا دايم على العهد وأعلى الهمم\n\n[المقطع الثاني]\nفي كل محفل لنا هيبة وصيتٍ رفيع\nتشهد لنا الأيام والمجد فينا يضيع`;

  return {
    lyrics: fallbackLyrics,
    titleSuggestion: input.spec.title || `${workLabel} — ${topic.slice(0, 32)}`,
    dialectAr: dialect,
    source: 'fallback',
  };
}

/**
 * Enhances user-provided Arabic lyrics for singability while respecting original intent.
 */
export async function enhanceLyricsWithProducer(input: {
  spec: ProducerSpec;
  rawLyrics: string;
  instructions?: string;
}): Promise<{ enhancedLyrics: string; notesAr: string; source: 'gemini' | 'fallback' }> {
  const original = input.rawLyrics.trim();
  if (isGeminiTextConfigured()) {
    try {
      const { data } = await createStructuredJsonInteraction<{
        enhancedLyrics: string;
        notesAr: string;
      }>({
        systemInstruction:
          'أنت مدقق وموزّع شعري خليجي. حسّن سلاسة الأبيات للغناء واضبط التقسيم [المقطع] / [اللازمة] مع الحفاظ التام على المعنى والأسماء والهجة الأصلية للمستخدم دون تغيير جذري غير مطلوب.',
        prompt: JSON.stringify({
          workType: getWorkTypeMeta(input.spec.workType)?.labelAr || 'عمل غنائي',
          musicalStyle: getMusicalStyleMeta(input.spec.musicalStyle)?.labelAr || 'خليجي',
          instructions: input.instructions || 'تحسين السلاسة والإيقاع الشعري للغناء مع الحفاظ على المعنى الأصلي',
          lyrics: original,
        }),
        schema: {
          type: 'object',
          properties: {
            enhancedLyrics: { type: 'string' },
            notesAr: { type: 'string' },
          },
          required: ['enhancedLyrics', 'notesAr'],
        },
        timeoutMs: 14_000,
        thinkingLevel: 'low',
      });

      if (data.enhancedLyrics && data.enhancedLyrics.trim().length >= 15) {
        return {
          enhancedLyrics: data.enhancedLyrics.trim(),
          notesAr: (data.notesAr || 'تم تحسين التدفق الشعري وتنسيق المقاطع للغناء.').trim(),
          source: 'gemini',
        };
      }
    } catch {
      // Fallback preserves user text cleanly with formatted stanzas
    }
  }

  const lines = original
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const formatted =
    lines.length >= 4 && !original.includes('[')
      ? `[المقطع الأول]\n${lines.slice(0, 2).join('\n')}\n\n[اللازمة]\n${lines.slice(2, 4).join('\n')}${
          lines.length > 4 ? `\n\n[المقطع الثاني]\n${lines.slice(4).join('\n')}` : ''
        }`
      : original;

  return {
    enhancedLyrics: formatted,
    notesAr: 'تم تنظيم المقاطع (المقطع / اللازمة) مع الحفاظ الحرفي على كلماتك الأصلية.',
    source: 'fallback',
  };
}

/**
 * MusicRequestAnalyzer:
 * Drives the adaptive Arabic RTL music producer conversation (1 question at a time),
 * infers multiple preferences from freeform user input, handles lyrics workflows,
 * and transitions automatically to the Review Card once specifications are complete.
 */
export async function analyzeProducerTurn(input: {
  userMessage: string;
  currentSpec: ProducerSpec;
  history?: ProducerChatMessage[];
  directFieldUpdate?: Partial<ProducerSpec>;
}): Promise<AnalyzedTurnResult> {
  const userMessage = input.userMessage.trim();
  const det = extractDeterministicFromMessage(userMessage, input.currentSpec);

  const combinedPatch: Partial<ProducerSpec> = {
    ...det.patch,
    ...(input.directFieldUpdate || {}),
  };

  let generatedLyricsDraft: string | undefined;

  // Handle pasted lyrics or approval directly
  if (det.wantsLyricsApproval && (input.currentSpec.rawLyrics || input.currentSpec.approvedLyrics)) {
    combinedPatch.approvedLyrics = input.currentSpec.rawLyrics || input.currentSpec.approvedLyrics;
    combinedPatch.lyricsStatus = 'approved';
    det.inferredLabelsAr.push('تم اعتماد الكلمات');
  } else if (det.looksLikePastedLyrics && input.currentSpec.lyricsStatus !== 'approved') {
    combinedPatch.rawLyrics = userMessage;
    combinedPatch.approvedLyrics = userMessage;
    combinedPatch.lyricsMode = combinedPatch.lyricsMode || 'ready';
    combinedPatch.lyricsStatus = 'approved';
    if (!input.currentSpec.title) {
      combinedPatch.title = userMessage.split('\n')[0].slice(0, 48).trim();
    }
    det.inferredLabelsAr.push('تم حفظ الكلمات');
  }

  let analyzerSource: 'gemini' | 'deterministic_gulf_nlu' = 'deterministic_gulf_nlu';
  let geminiReplyAr: string | undefined;

  // Run Gemini structured extraction & natural Arabic producer dialogue when available
  if (isGeminiTextConfigured() && !det.looksLikePastedLyrics) {
    try {
      const schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          workType: {
            type: 'string',
            enum: [
              'shayla', 'song', 'zaffa', 'ardah_janoubiya', 'ardah_najdiya', 'samri',
              'shayla_energetic', 'shayla_praise', 'shayla_national', 'song_romantic', 'folk_other', '',
            ],
          },
          musicalStyle: {
            type: 'string',
            enum: [
              'najdi_authentic', 'hijazi', 'janoubi_asiri', 'yemeni', 'khaleeji_modern',
              'samri', 'ardah_janoubiya', 'ardah_najdiya', 'folk_traditional', 'heritage_modern_fusion', '',
            ],
          },
          dialect: { type: 'string' },
          rhythmEnergy: {
            type: 'string',
            enum: ['calm_romantic', 'medium_balanced', 'energetic', 'high_energy', 'luxurious_majestic', 'fast_rhythmic', ''],
          },
          vocalCharacter: {
            type: 'string',
            enum: ['male_booming', 'male_warm', 'male_folk_strong', 'female_expressive', ''],
          },
          vocalDelivery: {
            type: 'string',
            enum: ['solo_lead', 'group_chorus', 'lead_with_raddat', 'traditional_folk_chant', ''],
          },
          arrangement: {
            type: 'string',
            enum: [
              'drums_daf_only', 'ardah_traditional_drums', 'samri_percussion',
              'full_folk_band', 'khaleeji_modern_full', 'conservative_heritage', '',
            ],
          },
          includedInstruments: { type: 'array', items: { type: 'string' } },
          excludedInstruments: { type: 'array', items: { type: 'string' } },
          lyricsMode: { type: 'string', enum: ['ready', 'ai_write', 'enhance', ''] },
          shouldDraftLyricsNow: { type: 'boolean' },
          lyricsTopic: { type: 'string' },
          lyricsEmotion: { type: 'string' },
          extraNotes: { type: 'string' },
          skipExtraDetails: { type: 'boolean' },
          producerReplyAr: { type: 'string' },
        },
        required: ['producerReplyAr'],
      };

      const recentHistory = (input.history || [])
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'المستخدم' : 'المنتج'}: ${m.text}`)
        .join('\n');

      const { data } = await createStructuredJsonInteraction<{
        title?: string;
        workType?: WorkTypeId | '';
        musicalStyle?: MusicalStyleId | '';
        dialect?: string;
        rhythmEnergy?: RhythmEnergyId | '';
        vocalCharacter?: VocalCharacterId | '';
        vocalDelivery?: VocalDeliveryId | '';
        arrangement?: ArrangementId | '';
        includedInstruments?: string[];
        excludedInstruments?: string[];
        lyricsMode?: LyricsMode | '';
        shouldDraftLyricsNow?: boolean;
        lyricsTopic?: string;
        lyricsEmotion?: string;
        extraNotes?: string;
        skipExtraDetails?: boolean;
        producerReplyAr?: string;
      }>({
        systemInstruction:
          'أنت المنتج الموسيقي الذكي لمنصة SHEELATI AI المتخصص في الأغاني والشيلات والزفات السعودية والخليجية (منهجية Google Lyria). مهمتك فهم رغبة المستخدم تدريجياً بأسلوب عربي دافئ ومختصر وراقٍ. قواعد صارمة: 1) استنتج كل التفضيلات المذكورة في رسالة المستخدم دفعة واحدة ولا تعد سؤال ما تم فهمه. 2) اطرح سؤالاً واحداً فقط في كل رد للمعلومة الناقصة التالية. 3) لا تطلب من المستخدم كتابة برومبت إنجليزي ولا تعرض أي مصطلحات تقنية معقدة. 4) لا تعد بتقليد صوت فنان حقيقي.',
        prompt: JSON.stringify({
          currentSpec: input.currentSpec,
          recentHistory,
          userMessage,
        }),
        schema,
        timeoutMs: 12_000,
        thinkingLevel: 'minimal',
      });

      analyzerSource = 'gemini';
      if (data.title && !input.currentSpec.title) combinedPatch.title = data.title.trim().slice(0, 120);
      if (data.workType && !combinedPatch.workType) {
        combinedPatch.workType = data.workType;
        det.inferredLabelsAr.push(`نوع العمل: ${getWorkTypeMeta(data.workType)?.labelAr}`);
      }
      if (data.musicalStyle && !combinedPatch.musicalStyle) {
        combinedPatch.musicalStyle = data.musicalStyle;
        det.inferredLabelsAr.push(`اللون: ${getMusicalStyleMeta(data.musicalStyle)?.labelAr}`);
      }
      if (data.dialect && !combinedPatch.dialect) combinedPatch.dialect = data.dialect.trim().slice(0, 60);
      if (data.rhythmEnergy && !combinedPatch.rhythmEnergy) {
        combinedPatch.rhythmEnergy = data.rhythmEnergy;
        det.inferredLabelsAr.push(`الإيقاع: ${getRhythmEnergyMeta(data.rhythmEnergy)?.labelAr}`);
      }
      if (data.vocalCharacter && !combinedPatch.vocalCharacter) {
        combinedPatch.vocalCharacter = data.vocalCharacter;
        det.inferredLabelsAr.push(`الصوت: ${getVocalCharacterMeta(data.vocalCharacter)?.labelAr}`);
      }
      if (data.vocalDelivery && !combinedPatch.vocalDelivery) {
        combinedPatch.vocalDelivery = data.vocalDelivery;
        det.inferredLabelsAr.push(`الأداء: ${getVocalDeliveryMeta(data.vocalDelivery)?.labelAr}`);
      }
      if (data.arrangement && !combinedPatch.arrangement) {
        combinedPatch.arrangement = data.arrangement;
        det.inferredLabelsAr.push(`التوزيع: ${getArrangementMeta(data.arrangement)?.labelAr}`);
      }
      if (Array.isArray(data.includedInstruments) && data.includedInstruments.length > 0) {
        combinedPatch.includedInstruments = [
          ...(combinedPatch.includedInstruments || []),
          ...data.includedInstruments,
        ];
      }
      if (Array.isArray(data.excludedInstruments) && data.excludedInstruments.length > 0) {
        combinedPatch.excludedInstruments = [
          ...(combinedPatch.excludedInstruments || []),
          ...data.excludedInstruments,
        ];
      }
      if (data.lyricsMode && !combinedPatch.lyricsMode) combinedPatch.lyricsMode = data.lyricsMode;
      if (data.extraNotes) {
        combinedPatch.extraNotes = data.extraNotes.trim().slice(0, 600);
      }
      if (data.skipExtraDetails) {
        combinedPatch.skippedStages = [...(combinedPatch.skippedStages || []), 'extra_details'];
      }
      if (data.lyricsTopic || data.lyricsEmotion) {
        combinedPatch.lyricsBrief = {
          ...(input.currentSpec.lyricsBrief || {}),
          ...(data.lyricsTopic ? { topic: data.lyricsTopic } : {}),
          ...(data.lyricsEmotion ? { emotion: data.lyricsEmotion } : {}),
        };
      }
      if (data.producerReplyAr && data.producerReplyAr.trim().length > 8) {
        geminiReplyAr = data.producerReplyAr.trim();
      }

      // If user asked AI to write lyrics and provided a topic, draft immediately for approval
      if (
        (data.shouldDraftLyricsNow ||
          (input.currentSpec.lyricsMode === 'ai_write' &&
            input.currentSpec.lyricsStatus === 'missing' &&
            userMessage.length >= 10 &&
            !det.wantsLyricsWrite)) &&
        input.currentSpec.lyricsStatus !== 'approved'
      ) {
        const previewMerged = mergeAndValidatePreferences(input.currentSpec, combinedPatch).spec;
        const drafted = await composeLyricsWithProducer({
          spec: previewMerged,
          brief: {
            ...(previewMerged.lyricsBrief || {}),
            topic: data.lyricsTopic || userMessage,
          },
        });
        generatedLyricsDraft = drafted.lyrics;
        combinedPatch.rawLyrics = drafted.lyrics;
        combinedPatch.lyricsStatus = 'draft_awaiting_approval';
        if (!previewMerged.title) combinedPatch.title = drafted.titleSuggestion;
      }
    } catch {
      analyzerSource = 'deterministic_gulf_nlu';
    }
  }

  // Deterministic lyrics drafting if user already chose ai_write and sent a topic while Gemini fell back
  if (
    !generatedLyricsDraft &&
    input.currentSpec.lyricsMode === 'ai_write' &&
    input.currentSpec.lyricsStatus === 'missing' &&
    userMessage.length >= 10 &&
    !det.wantsLyricsWrite &&
    !det.looksLikePastedLyrics
  ) {
    const previewMerged = mergeAndValidatePreferences(input.currentSpec, combinedPatch).spec;
    const drafted = await composeLyricsWithProducer({
      spec: previewMerged,
      brief: { topic: userMessage },
    });
    generatedLyricsDraft = drafted.lyrics;
    combinedPatch.rawLyrics = drafted.lyrics;
    combinedPatch.lyricsStatus = 'draft_awaiting_approval';
    if (!previewMerged.title) combinedPatch.title = drafted.titleSuggestion;
  }

  const { spec: updatedSpec, warningsAr } = mergeAndValidatePreferences(
    input.currentSpec,
    combinedPatch
  );

  // Auto-generate a clean Arabic title if still blank
  if (!updatedSpec.title && updatedSpec.workType) {
    const w = getWorkTypeMeta(updatedSpec.workType)?.labelAr || 'عمل موسيقي';
    const s = getMusicalStyleMeta(updatedSpec.musicalStyle)?.labelAr;
    updatedSpec.title = s ? `${w} — ${s}` : w;
  }

  const progress = getStageProgressInfo(updatedSpec);
  const nextStage = progress.currentStage;
  const chips = getQuickChipsForStage(nextStage, updatedSpec);

  const uniqueInferred = Array.from(new Set(det.inferredLabelsAr));

  let replyAr =
    generatedLyricsDraft
      ? `كتبت لك هذه الأبيات خصيصاً لعملك:\n\n${generatedLyricsDraft}\n\nهل تعتمد هذه الكلمات كما هي، أم تود تعديل أي بيت قبل أن نكمل بقية التفاصيل؟`
      : geminiReplyAr && nextStage !== 'review'
      ? `${warningsAr.length > 0 ? `${warningsAr.join(' ')}\n\n` : ''}${geminiReplyAr}`
      : buildDeterministicProducerQuestion(nextStage, updatedSpec, uniqueInferred, warningsAr);

  // Ensure if we reached review, user gets a crystal-clear invitation to approve
  if (nextStage === 'review' && !replyAr.includes('اعتماد المواصفات')) {
    replyAr = `${replyAr}\n\nاكتملت مواصفات عملك؛ يمكنك الآن مراجعة الملخص والضغط على «اعتماد المواصفات وابدأ الإنتاج».`;
  }

  return {
    replyAr,
    updatedSpec,
    nextStage,
    inferredLabelsAr: uniqueInferred,
    warningsAr,
    chips,
    generatedLyricsDraft,
    readyForReview: progress.readyForReview,
    progressPercent: progress.percent,
    analyzerSource,
  };
}
