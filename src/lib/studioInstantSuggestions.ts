import {
  GULF_MELODY_TEMPLATES,
  RHYTHM_PRESETS,
  StudioArrangementConfig,
} from './studioAudioEngine';

export type StudioStepNumber = 1 | 2 | 3 | 4 | 5;

export interface SuggestionMetric {
  labelAr: string;
  value: string;
}

export interface StepSuggestionItem {
  id: string;
  step: StudioStepNumber;
  source: 'gemini' | 'gulf_music_rules' | 'instant_ai';
  headlineAr: string;
  rationaleAr: string;
  tipsAr: string[];
  patch: Record<string, unknown>;
}

const MAQAM_LABELS_AR: Record<string, string> = {
  bayati: 'البياتي',
  hijaz: 'الحجاز',
  saba: 'الصبا',
  rast: 'الراست',
  nahawand: 'النهاوند',
  kurd: 'الكرد',
  ajam: 'العجم',
};

const TIMBRE_LABELS_AR: Record<string, string> = {
  nay: 'ناي شجي',
  oud_lead: 'عود رئيسي',
  rababa: 'ربابة بدوية',
};

const REVERB_LABELS_AR: Record<string, string> = {
  majlis: 'مجلس خليجي',
  hall: 'قصر الضيافة',
  plate: 'استوديو بليت',
  arena: 'قاعة العرضة',
  desert_canyon: 'صدى الصحراء',
  cathedral: 'مسرح ملكي',
};

const VOICE_LABELS_AR: Record<string, string> = {
  male_deep_powerful: 'فخم عميق',
  male_traditional_gulf: 'خليجي تراثي',
  male_warm_emotional: 'دافئ شجي',
  male_youthful: 'شبابي عصري',
  male_energetic: 'حماسي قوي',
};

const VOCAL_PERF_LABELS_AR: Record<string, string> = {
  solo: 'منفرد نقي',
  stereo_doubling: 'تضعيف ستيريو',
  double_tracking: 'طبقة مزدوجة',
};

function detectPoemTheme(text: string): 'epic' | 'emotional' | 'festive' | 'samri' {
  const t = text || '';
  if (/(عرضة|فخر|مجد|سيف|دار|وطن|راية|سلمان|عز|هيبة|فزعة|قوة|صدارة|طولات)/.test(t)) {
    return 'epic';
  }
  if (/(شوق|حنين|دمع|ليل|غربة|وداع|حزن|شجي|فراق|هجر|وله|طيف)/.test(t)) {
    return 'emotional';
  }
  if (/(زفة|عريس|عروس|فرح|مبروك|تخرج|ليلة|سعد|عرس|هلا|بدر|ورد)/.test(t)) {
    return 'festive';
  }
  return 'samri';
}

export function summarizeSuggestionMetrics(
  step: StudioStepNumber,
  patch: Record<string, unknown>
): SuggestionMetric[] {
  const out: SuggestionMetric[] = [];
  if (step === 1) {
    if (typeof patch.maqam === 'string') {
      out.push({ labelAr: 'المقام', value: MAQAM_LABELS_AR[patch.maqam] || patch.maqam });
    }
    if (typeof patch.bpm === 'number') {
      out.push({ labelAr: 'السرعة', value: `${patch.bpm} BPM` });
    }
    if (typeof patch.leadTimbre === 'string') {
      out.push({ labelAr: 'الخامة', value: TIMBRE_LABELS_AR[patch.leadTimbre] || patch.leadTimbre });
    }
    if (Array.isArray(patch.melodyPattern)) {
      const notesCount = patch.melodyPattern.filter((n) => Number(n) >= 0).length;
      out.push({ labelAr: 'النغمات', value: `${notesCount} / 16` });
    }
  } else if (step === 2) {
    if (typeof patch.rhythmId === 'string') {
      const r = RHYTHM_PRESETS[patch.rhythmId];
      out.push({ labelAr: 'الإيقاع', value: r ? r.nameAr : patch.rhythmId });
    }
    if (typeof patch.bpm === 'number') {
      out.push({ labelAr: 'السرعة', value: `${patch.bpm} BPM` });
    }
    const rg = patch.rhythmGrid as StudioArrangementConfig['rhythmGrid'] | undefined;
    if (rg && Array.isArray(rg.dum)) {
      const dums = rg.dum.filter(Boolean).length;
      const claps = rg.claps.filter(Boolean).length;
      out.push({ labelAr: 'الدم / الصفقة', value: `${dums} دم · ${claps} صفقة` });
    }
  } else if (step === 3) {
    if (typeof patch.reverbType === 'string') {
      out.push({ labelAr: 'القاعة', value: REVERB_LABELS_AR[patch.reverbType] || patch.reverbType });
    }
    if (typeof patch.reverb === 'number') {
      out.push({ labelAr: 'الصدى', value: `${patch.reverb}%` });
    }
    if (typeof patch.echo === 'number') {
      out.push({ labelAr: 'الترديد', value: `${patch.echo}%` });
    }
    if (typeof patch.stereoWidth === 'number') {
      out.push({ labelAr: 'الستيريو', value: `${patch.stereoWidth}%` });
    }
  } else if (step === 4) {
    if (typeof patch.eqLowDb === 'number') {
      out.push({ labelAr: 'عمق Low', value: `${patch.eqLowDb >= 0 ? '+' : ''}${patch.eqLowDb} dB` });
    }
    if (typeof patch.eqMidDb === 'number') {
      out.push({ labelAr: 'وسط Mid', value: `${patch.eqMidDb >= 0 ? '+' : ''}${patch.eqMidDb} dB` });
    }
    if (typeof patch.eqHighDb === 'number') {
      out.push({ labelAr: 'بريق High', value: `${patch.eqHighDb >= 0 ? '+' : ''}${patch.eqHighDb} dB` });
    }
    if (typeof patch.fadeOutSec === 'number') {
      out.push({ labelAr: 'تلاشي', value: `${patch.fadeOutSec}s` });
    }
  } else if (step === 5) {
    if (typeof patch.voiceProfileId === 'string') {
      out.push({
        labelAr: 'الصوت',
        value: VOICE_LABELS_AR[patch.voiceProfileId] || patch.voiceProfileId,
      });
    }
    if (typeof patch.vocalPerformanceType === 'string') {
      out.push({
        labelAr: 'الأداء',
        value: VOCAL_PERF_LABELS_AR[patch.vocalPerformanceType] || patch.vocalPerformanceType,
      });
    }
    if (typeof patch.vocalBalance === 'number') {
      out.push({ labelAr: 'البروز', value: `${patch.vocalBalance}%` });
    }
    if (typeof patch.vocalEntryDelaySec === 'number') {
      out.push({ labelAr: 'الدخول', value: `${patch.vocalEntryDelaySec}s` });
    }
  }
  return out;
}

/**
 * Generates 3 immediate, context-aware Gulf Shayla suggestions for every studio step (1..5)
 * so the producer gets instant zero-wait recommendations before or alongside live Gemini advice.
 */
export function buildInstantStepSuggestions(
  step: StudioStepNumber,
  config: StudioArrangementConfig,
  activeRhythmId: string
): StepSuggestionItem[] {
  const theme = detectPoemTheme(`${config.title || ''} ${config.lyrics || ''}`);

  if (step === 1) {
    const ardahTpl = GULF_MELODY_TEMPLATES.find((t) => t.id === 'ardah_pride_march') || GULF_MELODY_TEMPLATES[1];
    const samriTpl = GULF_MELODY_TEMPLATES.find((t) => t.id === 'samri_najdi_classic') || GULF_MELODY_TEMPLATES[0];
    const hajeeniTpl = GULF_MELODY_TEMPLATES.find((t) => t.id === 'hajeeni_desert_soul') || GULF_MELODY_TEMPLATES[2];
    const zaffaTpl = GULF_MELODY_TEMPLATES.find((t) => t.id === 'royal_zaffa_anthem') || GULF_MELODY_TEMPLATES[5];
    const khobaitiTpl = GULF_MELODY_TEMPLATES.find((t) => t.id === 'khobaiti_festive_hook') || GULF_MELODY_TEMPLATES[3];

    const primaryTpl =
      theme === 'epic'
        ? ardahTpl
        : theme === 'emotional'
        ? hajeeniTpl
        : theme === 'festive'
        ? zaffaTpl
        : samriTpl;

    const alt1 = primaryTpl.id === samriTpl.id ? ardahTpl : samriTpl;
    const alt2 = primaryTpl.id === khobaitiTpl.id ? hajeeniTpl : khobaitiTpl;

    const toStep1Item = (
      id: string,
      tpl: typeof primaryTpl,
      headlineAr: string,
      rationaleAr: string
    ): StepSuggestionItem => ({
      id,
      step: 1,
      source: 'instant_ai',
      headlineAr,
      rationaleAr,
      tipsAr: [
        'انقر على أي خلية في شبكة النغمات أدناه لتعديل اللحن يدوياً بعد التطبيق.',
        'جرّب زر سماع سلم المقام للتأكد من مناسبة القرار والجواب لصوت الفنان.',
      ],
      patch: {
        maqam: tpl.maqam,
        regionalStyle: tpl.regionalStyle,
        bpm: tpl.bpm,
        variant: tpl.variant,
        leadTimbre: tpl.leadTimbre,
        melodyTemplateId: tpl.id,
        melodyPattern: [...tpl.pattern],
      },
    });

    return [
      toStep1Item(
        'step1_best_match',
        primaryTpl,
        `الأنسب لقصيدتك: ${primaryTpl.nameAr}`,
        theme === 'epic'
          ? 'تحليل الأبيات يُظهر طابع الفخر والهيبة؛ مقام الحجاز والعود الرئيسي يبرزان قوة المطلع.'
          : theme === 'emotional'
          ? 'الكلمات تحمل شجناً وعاطفة؛ مقام الصبا والربابة يمنحان مساحة تعبيرية مؤثرة.'
          : theme === 'festive'
          ? 'الأبيات احتفالية ومشرقة؛ مقام النهاوند يعطي فخامة واستقبالاً ملكياً متوازناً.'
          : 'مقام البياتي بإيقاع السامري النجدي يحقق توازناً أصيلاً ومحبباً للأذن الخليجية.'
      ),
      toStep1Item(
        'step1_alt_heritage',
        alt1,
        `بديل تراثي: ${alt1.nameAr}`,
        'صياغة نغمية سعودية تقليدية بوقفات واضحة بين الشطرين تسهل الأداء الإنشادي.'
      ),
      toStep1Item(
        'step1_alt_modern',
        alt2,
        `بديل حيوي: ${alt2.nameAr}`,
        'جملة لحنية متصاعدة بحركة إيقاعية نشطة مناسبة للمداخل الحماسية واللازمة المتكررة.'
      ),
    ];
  }

  if (step === 2) {
    const primaryKey =
      theme === 'epic' || config.regionalStyle === 'ardah'
        ? 'ardah'
        : theme === 'emotional' || config.maqam === 'saba'
        ? 'hajeeni'
        : theme === 'festive'
        ? 'zaffa_gulf'
        : activeRhythmId && RHYTHM_PRESETS[activeRhythmId]
        ? activeRhythmId
        : 'samri';
    const alt1Key = primaryKey === 'samri' ? 'dosari' : 'samri';
    const alt2Key = primaryKey === 'khobaiti' ? 'khaleeji' : 'khobaiti';

    const makeRhythmItem = (
      id: string,
      rKey: string,
      prefix: string,
      rationaleAr: string
    ): StepSuggestionItem => {
      const r = RHYTHM_PRESETS[rKey] || RHYTHM_PRESETS.samri;
      return {
        id,
        step: 2,
        source: 'instant_ai',
        headlineAr: `${prefix}: ${r.nameAr}`,
        rationaleAr,
        tipsAr: [
          'يمكنك تشغيل أو إطفاء أي ضربة في شبكة الدم والتك والصفقة يدوياً مباشرة.',
        ],
        patch: {
          rhythmId: r.id,
          bpm: r.bpm,
          rhythmGrid: {
            dum: [...r.grid.dum],
            tak: [...r.grid.tak],
            claps: [...r.grid.claps],
            oud: [...r.grid.oud],
          },
        },
      };
    };

    return [
      makeRhythmItem(
        'step2_best',
        primaryKey,
        'المتناغم مع لحنك',
        'توزيع مضبوط للدفوف والصفقة والعود يتماشى مع مقام وسرعة الخطوة الأولى دون ازدحام.'
      ),
      makeRhythmItem(
        'step2_alt1',
        alt1Key,
        'خيار تراثي بديل',
        'يمنح ثقلاً نجدياً وخليجياً متماسكاً مع إبراز واضح لنبضة الدم الأساسية.'
      ),
      makeRhythmItem(
        'step2_alt2',
        alt2Key,
        'خيار حركي حيوي',
        'إيقاع مرن بضربات تك وصفقة نشطة يرفع طاقة الشيلة في اللازمة.'
      ),
    ];
  }

  if (step === 3) {
    return [
      {
        id: 'step3_balanced',
        step: 3,
        source: 'instant_ai',
        headlineAr: 'توزيع خليجي متوازن (فراغ نظيف للفنان)',
        rationaleAr:
          'توجيه العود يساراً والصفقة يميناً يُبقي المنتصف مفتوحاً ونقياً لتركيب صوت الفنان لاحقاً.',
        tipsAr: ['يمكنك تعديل كل قناة (Gain / Pan / Solo / Mute) يدوياً في الميكسر أدناه.'],
        patch: {
          noMusic: false,
          reverbType: 'hall',
          reverb: 44,
          reverbDecaySec: 2.9,
          reverbShimmer: 24,
          echo: 26,
          echoMode: 'tape_warm',
          echoSync: '3/16',
          stereoWidth: 84,
          channels: {
            lead: { volume: 84, pan: 0, muted: false, solo: false },
            oud: { volume: 86, pan: -22, muted: false, solo: false },
            daf: { volume: 80, pan: 0, muted: false, solo: false },
            claps: { volume: 68, pan: 20, muted: false, solo: false },
            strings: { volume: 56, pan: 14, muted: false, solo: false },
            bass: { volume: 58, pan: 0, muted: false, solo: false },
          },
        },
      },
      {
        id: 'step3_epic_arena',
        step: 3,
        source: 'instant_ai',
        headlineAr: 'توزيع مسرحي فخم (قاعة العرضة)',
        rationaleAr:
          'يعزز حضور الدفوف والعود والصفقة مع اتساع ستيريو عالٍ وصدى قاعة مهيبة لشيلات الفخر.',
        tipsAr: ['مناسب جداً لقصائد العرضة والوطن والمدح.'],
        patch: {
          noMusic: false,
          reverbType: 'arena',
          reverb: 52,
          reverbDecaySec: 3.8,
          reverbShimmer: 28,
          echo: 28,
          echoMode: 'ping_pong',
          echoSync: '1/4',
          stereoWidth: 92,
          channels: {
            lead: { volume: 86, pan: 0, muted: false, solo: false },
            oud: { volume: 88, pan: -26, muted: false, solo: false },
            daf: { volume: 90, pan: 0, muted: false, solo: false },
            claps: { volume: 80, pan: 24, muted: false, solo: false },
            strings: { volume: 60, pan: 16, muted: false, solo: false },
            bass: { volume: 72, pan: 0, muted: false, solo: false },
          },
        },
      },
      {
        id: 'step3_desert_warm',
        step: 3,
        source: 'instant_ai',
        headlineAr: 'توزيع شجي رحب (صدى الصحراء)',
        rationaleAr:
          'يبرز الناي والوتريات الدافئة بصدى عميق وإيقاع هادئ يليق بالشيلات العاطفية والهجيني.',
        tipsAr: ['يمكن تفعيل خيار "بدون موسيقى" أعلاه إذا أردت دفوفاً وصفقة فقط.'],
        patch: {
          noMusic: false,
          reverbType: 'desert_canyon',
          reverb: 56,
          reverbDecaySec: 4.3,
          reverbShimmer: 34,
          echo: 36,
          echoMode: 'ping_pong',
          echoSync: '3/16',
          stereoWidth: 86,
          channels: {
            lead: { volume: 88, pan: 0, muted: false, solo: false },
            oud: { volume: 74, pan: -18, muted: false, solo: false },
            daf: { volume: 62, pan: 0, muted: false, solo: false },
            claps: { volume: 42, pan: 18, muted: false, solo: false },
            strings: { volume: 74, pan: 15, muted: false, solo: false },
            bass: { volume: 54, pan: 0, muted: false, solo: false },
          },
        },
      },
    ];
  }

  if (step === 4) {
    return [
      {
        id: 'step4_vocal_pocket',
        step: 4,
        source: 'instant_ai',
        headlineAr: 'ماسترينج تفريغ مساحة الفنان (Vocal Pocket)',
        rationaleAr:
          'يخفف ازدحام الترددات الوسطى (-1 dB) ويرفع دفء القاع ولمعان الأعلى لتجهيز اللحن لصوت الفنان.',
        tipsAr: ['اضبط منزلقات المعادل والتلاشي يدوياً بالأسفل إذا أردت طابعاً أكثر حدة أو دفئاً.'],
        patch: {
          eqLowDb: 1.5,
          eqMidDb: -1.0,
          eqHighDb: 1.5,
          reverbLowCutHz: 210,
          vocalFxSend: 128,
          fadeInSec: 0.4,
          fadeOutSec: 1.2,
        },
      },
      {
        id: 'step4_deep_warm',
        step: 4,
        source: 'instant_ai',
        headlineAr: 'ماسترينج دافئ وعميق (إبراز الدف والعود)',
        rationaleAr:
          'يرفع الترددات المنخفضة (+2.5 dB) ويحافظ على دفء العود والإيقاع الخليجي بدون قسوة.',
        tipsAr: ['مثالي للعرضة والسامري والهجيني الهادئ.'],
        patch: {
          eqLowDb: 2.5,
          eqMidDb: 0.0,
          eqHighDb: 0.5,
          reverbLowCutHz: 190,
          vocalFxSend: 122,
          fadeInSec: 0.5,
          fadeOutSec: 1.5,
        },
      },
      {
        id: 'step4_crisp_studio',
        step: 4,
        source: 'instant_ai',
        headlineAr: 'ماسترينج استوديو لامع وواضح',
        rationaleAr:
          'يضيف بريقاً واضحاً (+2.5 dB) مع قطع سفلي محكم للصدى ليخرج اللحن بنقاء بث إذاعي.',
        tipsAr: ['جرّب التبديل إلى 24-bit WAV عند تصدير اللحن النهائي.'],
        patch: {
          eqLowDb: 0.5,
          eqMidDb: -0.5,
          eqHighDb: 2.5,
          reverbLowCutHz: 250,
          vocalFxSend: 132,
          fadeInSec: 0.3,
          fadeOutSec: 1.0,
        },
      },
    ];
  }

  // Step 5: Artist Vocal Compositing
  const recommendedVoice =
    theme === 'epic'
      ? 'male_deep_powerful'
      : theme === 'emotional'
      ? 'male_warm_emotional'
      : theme === 'festive'
      ? 'male_youthful'
      : 'male_traditional_gulf';

  return [
    {
      id: 'step5_best_voice',
      step: 5,
      source: 'instant_ai',
      headlineAr: `المرشّح لقصيدتك: ${VOICE_LABELS_AR[recommendedVoice] || 'خليجي تراثي'}`,
      rationaleAr:
        'توافق مباشر مع طابع الأبيات وسرعة اللحن مع دخول مضبوط بعد المطلع الإيقاعي (0.85s).',
      tipsAr: [
        'بعد التطبيق، اضغط زر "تركيب صوت الفنان بالذكاء الاصطناعي على اللحن" للاستماع والمقارنة.',
      ],
      patch: {
        voiceProfileId: recommendedVoice,
        vocalPerformanceType: theme === 'epic' ? 'stereo_doubling' : 'solo',
        vocalBalance: theme === 'emotional' ? 86 : 82,
        vocalEntryDelaySec: 0.85,
        vocalFxSend: theme === 'emotional' ? 138 : 126,
      },
    },
    {
      id: 'step5_epic_doubling',
      step: 5,
      source: 'instant_ai',
      headlineAr: 'أداء فخم بتضعيف ستيريو للهيبة والفخر',
      rationaleAr:
        'يجمع البصمة العميقة القوية مع تضعيف ستيريو عريض يمنح الأبيات حضوراً مسرحياً ضخماً.',
      tipsAr: ['يمكنك التبديل الفوري بين الشيلة الكاملة واللحن الصافي للمقارنة.'],
      patch: {
        voiceProfileId: 'male_deep_powerful',
        vocalPerformanceType: 'stereo_doubling',
        vocalBalance: 84,
        vocalEntryDelaySec: 0.9,
        vocalFxSend: 132,
      },
    },
    {
      id: 'step5_warm_intimate',
      step: 5,
      source: 'instant_ai',
      headlineAr: 'أداء دافئ منفرد بحضور عاطفي قريب',
      rationaleAr:
        'يركز على نقاء الحروف ودفء الطبقة المتوسطة بأداء منفرد متوازن ومريح للأذن.',
      tipsAr: ['استخدم زر التشكيل التلقائي (AI) أعلاه لضبط نطق الكلمات النبطية.'],
      patch: {
        voiceProfileId: 'male_warm_emotional',
        vocalPerformanceType: 'solo',
        vocalBalance: 88,
        vocalEntryDelaySec: 0.75,
        vocalFxSend: 140,
      },
    },
  ];
}
