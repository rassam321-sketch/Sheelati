import { isGeminiConfigured } from './geminiService';
import { createStructuredJsonInteraction } from './geminiTextClient';
import { STANDARDIZED_VOICE_PROFILES } from './voiceProfileEngine';

export type StudioAdvisorStep = 1 | 2 | 3 | 4 | 5;

export interface StudioAdvisorContext {
  title?: string;
  lyrics?: string;
  maqam?: string;
  regionalStyle?: string;
  bpm?: number;
  variant?: 'A' | 'B' | 'C';
  rhythmId?: string;
  melodyPattern?: number[];
  leadTimbre?: 'nay' | 'oud_lead' | 'rababa';
  noMusic?: boolean;
  reverbType?: string;
  reverb?: number;
  echo?: number;
  eqLowDb?: number;
  eqMidDb?: number;
  eqHighDb?: number;
  vocalProfileId?: string;
  vocalPerformanceType?: 'solo' | 'stereo_doubling' | 'double_tracking';
  vocalBalance?: number;
}

export interface StudioStepAiAdvice {
  step: StudioAdvisorStep;
  source: 'gemini' | 'gulf_music_rules';
  headlineAr: string;
  rationaleAr: string;
  tipsAr: string[];
  patch: Record<string, unknown>;
}

const VALID_MAQAMS = ['bayati', 'hijaz', 'saba', 'rast', 'nahawand', 'kurd', 'ajam'] as const;
const VALID_RHYTHMS = [
  'samri',
  'ardah',
  'khobaiti',
  'dosari',
  'khaleeji',
  'adani',
  'khatwah',
  'hajeeni',
  'naqouz',
  'yanbawi',
  'badawi',
  'zaffa_gulf',
] as const;
const VALID_REVERB_TYPES = [
  'majlis',
  'hall',
  'plate',
  'arena',
  'desert_canyon',
  'cathedral',
] as const;
const VALID_ECHO_MODES = ['stereo', 'ping_pong', 'slapback', 'tape_warm'] as const;
const VALID_ECHO_SYNCS = ['1/8', '3/16', '1/4', '3/8'] as const;
const VALID_TIMBRES = ['nay', 'oud_lead', 'rababa'] as const;
const VALID_VOCAL_PERF = ['solo', 'stereo_doubling', 'double_tracking'] as const;

const ACTIVE_SOLO_VOICE_IDS = STANDARDIZED_VOICE_PROFILES.filter(
  (p) => p.availabilityStatus === 'active'
).map((p) => p.voiceId);

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeMelodyArray(arr: unknown, fallback: number[]): number[] {
  if (!Array.isArray(arr) || arr.length !== 16) return fallback;
  return arr.map((v, idx) => {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return fallback[idx];
    if (n < 0) return -1;
    return Math.min(7, n);
  });
}

function sanitizeBinaryGridRow(arr: unknown, fallback: number[]): number[] {
  if (!Array.isArray(arr) || arr.length !== 16) return fallback;
  return arr.map((v) => (Number(v) > 0 ? 1 : 0));
}

function detectPoemTheme(text: string): 'epic' | 'emotional' | 'festive' | 'samri' {
  const t = text || '';
  if (/(عرضة|فخر|مجد|سيف|دار|وطن|راية|سلمان|عز|هيبة|فزعة|قوة|صدارة)/.test(t)) {
    return 'epic';
  }
  if (/(شوق|حنين|دمع|ليل|غربة|وداع|حزن|شجي|فراق|هجر|وله)/.test(t)) {
    return 'emotional';
  }
  if (/(زفة|عريس|عروس|فرح|مبروك|تخرج|ليلة|سعد|عرس|هلا)/.test(t)) {
    return 'festive';
  }
  return 'samri';
}

function buildFallbackAdvice(
  step: StudioAdvisorStep,
  ctx: StudioAdvisorContext
): StudioStepAiAdvice {
  const combinedText = `${ctx.title || ''} ${ctx.lyrics || ''}`;
  const theme = detectPoemTheme(combinedText);

  if (step === 1) {
    if (theme === 'epic') {
      return {
        step: 1,
        source: 'gulf_music_rules',
        headlineAr: 'لحن عرضة وفخر على مقام الحجاز (118 BPM)',
        rationaleAr:
          'الأبيات تحمل طابع الفخر والهيبة؛ يبرز مقام الحجاز مع صعود قوي نحو الجواب الخامس والثامن طابع النداء والجواب السعودي.',
        tipsAr: [
          'استخدم نغمة العود الرئيسي لإبراز قوة المطلع الشعري.',
          'السكتة في الخطوة 8 و 16 تمنح المنشد نفساً طبيعياً بين الشطرين.',
        ],
        patch: {
          maqam: 'hijaz',
          regionalStyle: 'ardah',
          bpm: 118,
          variant: 'C',
          leadTimbre: 'oud_lead',
          melodyTemplateId: 'ardah_pride_march',
          melodyPattern: [4, 4, 5, 7, 5, 4, 3, -1, 7, 6, 5, 4, 3, 2, 0, -1],
        },
      };
    }
    if (theme === 'emotional') {
      return {
        step: 1,
        source: 'gulf_music_rules',
        headlineAr: 'لحن هجيني شجي على مقام الصبا (84 BPM)',
        rationaleAr:
          'طابع الكلمات عاطفي وشجي؛ مقام الصبا بسرعة هادئة وخامة الربابة يبرز الشجن النبطي والوقفات التعبيرية.',
        tipsAr: [
          'تجنّب الازدحام النغمي لإتاحة مساحة عاطفية لصوت الفنان لاحقاً.',
          'يمكنك تعديل الخطوات 6 و 15 لزيادة الإطالة اللحنية عند القافية.',
        ],
        patch: {
          maqam: 'saba',
          regionalStyle: 'hajeeni',
          bpm: 84,
          variant: 'A',
          leadTimbre: 'rababa',
          melodyTemplateId: 'hajeeni_desert_soul',
          melodyPattern: [2, 3, 2, 1, 0, -1, 3, 4, 3, 2, 1, 2, 1, 0, -1, 0],
        },
      };
    }
    if (theme === 'festive') {
      return {
        step: 1,
        source: 'gulf_music_rules',
        headlineAr: 'لحن احتفالي راقٍ على مقام النهاوند (96 BPM)',
        rationaleAr:
          'الأبيات مناسبة للأفراح والزفات؛ مقام النهاوند يعطي إشراقاً وفخامة ملكية متوازنة.',
        tipsAr: [
          'الاستقرار على الدرجة الخامسة ثم الهبوط للقرار يعطي جملة استقبال فخمة.',
          'جرّب معاينة سلم المقام ثم تخصيص نغمات الشطر الثاني يدوياً.',
        ],
        patch: {
          maqam: 'nahawand',
          regionalStyle: 'zaffa_gulf',
          bpm: 96,
          variant: 'B',
          leadTimbre: 'nay',
          melodyTemplateId: 'royal_zaffa_anthem',
          melodyPattern: [0, 2, 4, 5, 4, 2, 3, -1, 4, 5, 7, 5, 4, 2, 0, -1],
        },
      };
    }
    return {
      step: 1,
      source: 'gulf_music_rules',
      headlineAr: 'لحن سامري نجدي أصيل على مقام البياتي (94 BPM)',
      rationaleAr:
        'مقام البياتي هو العمود الفقري للشيلات النجدية والسامري؛ يمنح توازناً أصيلاً بين الوقار والانسيابية.',
      tipsAr: [
        'الصعود التدريجي من القرار للخامسة يمهد لدخول الكورال أو الرد.',
        'انقر على أي خلية في الشبكة لإضافة زخرفة مقامية خاصة بك.',
      ],
      patch: {
        maqam: 'bayati',
        regionalStyle: 'samri',
        bpm: 94,
        variant: 'A',
        leadTimbre: 'nay',
        melodyTemplateId: 'samri_najdi_classic',
        melodyPattern: [0, 2, 3, 4, 3, 2, 1, 0, -1, 4, 5, 4, 3, 2, 1, 0],
      },
    };
  }

  if (step === 2) {
    if (theme === 'epic' || ctx.regionalStyle === 'ardah') {
      return {
        step: 2,
        source: 'gulf_music_rules',
        headlineAr: 'إيقاع العرضة النجدية مع دفوف حماسية وصفقة متزنة',
        rationaleAr:
          'يتناغم إيقاع العرضة بضربات الدم الثقيلة في الخطوات (1، 4، 5، 9) مع اللحن الحماسي ويبرز هيبة الأبيات.',
        tipsAr: [
          'الإبقاء على الصفقة في الخطوات 5 و 13 يمنع ازدحام الترددات المتوسطة.',
          'يمكنك تفعيل ميزان الإيقاع للتحقق من تزامن الضربات مع اللحن.',
        ],
        patch: {
          rhythmId: 'ardah',
          bpm: clamp(ctx.bpm, 108, 130, 118),
          rhythmGrid: {
            dum: [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
            tak: [0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0],
            claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
            oud: [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
          },
        },
      };
    }
    if (theme === 'emotional' || ctx.maqam === 'saba') {
      return {
        step: 2,
        source: 'gulf_music_rules',
        headlineAr: 'إيقاع الهجيني الهادئ بمساحة تنفس واسعة',
        rationaleAr:
          'تقليل كثافة ضربات التك والصفقة يحافظ على شجن اللحن ويعطي صوت المنشد حضوراً مؤثراً.',
        tipsAr: [
          'أبقِ الدم متباعداً لتعزيز إحساس المسحوب والهجيني الصحراوي.',
          'نقرات العود المتزنة تحفظ الوزن دون التشويش على الكلمات.',
        ],
        patch: {
          rhythmId: 'hajeeni',
          bpm: clamp(ctx.bpm, 76, 92, 84),
          rhythmGrid: {
            dum: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
            tak: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0],
            claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
            oud: [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0],
          },
        },
      };
    }
    if (theme === 'festive') {
      return {
        step: 2,
        source: 'gulf_music_rules',
        headlineAr: 'إيقاع الزفة الملكية الخليجية المهيبة',
        rationaleAr:
          'يجمع بين وقار المطلع وصفقة الاحتفال الموزونة ليناسب المداخل والأفراح الخليجية.',
        tipsAr: [
          'يمكنك التبديل إلى الخبيتي الحجازي إذا أردت وتيرة أسرع وأكثر حركة.',
        ],
        patch: {
          rhythmId: 'zaffa_gulf',
          bpm: clamp(ctx.bpm, 88, 102, 94),
          rhythmGrid: {
            dum: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0],
            tak: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1],
            claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
            oud: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0],
          },
        },
      };
    }
    return {
      step: 2,
      source: 'gulf_music_rules',
      headlineAr: 'إيقاع السامري النجدي المتوازن',
      rationaleAr:
        'إيقاع السامري يخلق تماسكاً مثالياً مع مقام البياتي والعود والصفقة الخليجية الجماعية.',
      tipsAr: [
        'جرب إضافة ضربة صفقة إضافية في الخطوة 16 لخلق نقلة حيوية مع بداية كل دورة.',
      ],
      patch: {
        rhythmId: 'samri',
        bpm: clamp(ctx.bpm, 88, 104, 94),
        rhythmGrid: {
          dum: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
          tak: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
          claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
          oud: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
        },
      },
    };
  }

  if (step === 3) {
    const isEpic = theme === 'epic';
    const isEmotional = theme === 'emotional';
    return {
      step: 3,
      source: 'gulf_music_rules',
      headlineAr: isEpic
        ? 'توزيع مسرحي فخم (عود + دفوف قوية + قاعة عرضة)'
        : isEmotional
        ? 'توزيع شجي رحب (ناي ووتريات دافئة + صدى الصحراء)'
        : 'توزيع خليجي متوازن (عود يمين/يسار + قصر الضيافة)',
      rationaleAr:
        'تم توزيع الآلات ستيريو (العود يساراً قليلاً والصفقة والوتريات يميناً) لإبقاء المنتصف (Center) نقياً تماماً لصوت الفنان في الخطوة الخامسة.',
      tipsAr: [
        'توجيه العود إلى L22 والصفقة إلى R20 يوسع المشهد الصوتي دون تشويش على الصوت الرئيسي.',
        'خفّضنا البيس والوتريات قليلاً للحفاظ على وضوح الكلمات العربية.',
      ],
      patch: {
        noMusic: false,
        reverbType: isEpic ? 'arena' : isEmotional ? 'desert_canyon' : 'hall',
        reverb: isEpic ? 52 : isEmotional ? 56 : 44,
        reverbDecaySec: isEpic ? 3.8 : isEmotional ? 4.4 : 2.9,
        reverbShimmer: isEmotional ? 34 : 24,
        echo: isEmotional ? 36 : 26,
        echoMode: isEmotional ? 'ping_pong' : isEpic ? 'ping_pong' : 'tape_warm',
        echoSync: isEpic ? '1/4' : '3/16',
        stereoWidth: isEpic ? 90 : 84,
        channels: {
          lead: { volume: 84, pan: 0, muted: false, solo: false },
          oud: { volume: isEmotional ? 76 : 86, pan: -22, muted: false, solo: false },
          daf: { volume: isEpic ? 88 : isEmotional ? 64 : 80, pan: 0, muted: false, solo: false },
          claps: { volume: isEpic ? 78 : isEmotional ? 42 : 68, pan: 20, muted: false, solo: false },
          strings: { volume: isEmotional ? 72 : 56, pan: 14, muted: false, solo: false },
          bass: { volume: isEpic ? 70 : 58, pan: 0, muted: false, solo: false },
        },
      },
    };
  }

  if (step === 4) {
    return {
      step: 4,
      source: 'gulf_music_rules',
      headlineAr: 'ماسترينج نظيف مع تفريغ مساحة لصوت الفنان (Vocal Pocket)',
      rationaleAr:
        'تم رفع العمق الدافئ قليلاً (+1.5 dB)، وتخفيف ازدحام الترددات الوسطى (-1 dB)، وتفعيل فلتر القطع السفلي للصدى عند 210 Hz ليخرج اللحن النهائي لامعاً وجاهزاً لتركيب صوت الفنان.',
      tipsAr: [
        'تدرّج الدخول 0.4 ثانية والخروج 1.2 ثانية يعطي نهاية استوديو احترافية.',
        'يمكنك تصدير اللحن الصافي الآن أو اعتماده للانتقال فوراً لتركيب صوت الفنان.',
      ],
      patch: {
        eqLowDb: 1.5,
        eqMidDb: -1,
        eqHighDb: 1.5,
        reverbLowCutHz: 210,
        vocalFxSend: 128,
        fadeInSec: 0.4,
        fadeOutSec: 1.2,
      },
    };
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
  const safeVoice = ACTIVE_SOLO_VOICE_IDS.includes(recommendedVoice)
    ? recommendedVoice
    : ACTIVE_SOLO_VOICE_IDS[0] || 'male_deep_powerful';

  return {
    step: 5,
    source: 'gulf_music_rules',
    headlineAr:
      theme === 'epic'
        ? 'صوت فخم عميق مع تضعيف ستيريو للهيبة والفخر'
        : theme === 'emotional'
        ? 'صوت دافئ وشجي بأداء منفرد وحضور متوازن'
        : 'صوت خليجي تراثي أصيل متوازن مع العود والدف',
    rationaleAr:
      'تم اختيار البصمة الصوتية ونسبة التوازن وتأخير الدخول (0.85 ثانية) بحيث يبدأ المطلع الإيقاعي أولاً ثم يدخل الفنان بثبات ووضوح كامل فوق اللحن.',
    tipsAr: [
      'استخدم زر المقارنة A/B للتنقل السريع بين اللحن وحده والشيلة الكاملة بصوت الفنان.',
      'تشكيل الكلمات النبطية الصعبة يرفع دقة النطق الخليجي بشكل ملحوظ.',
    ],
    patch: {
      voiceProfileId: safeVoice,
      vocalPerformanceType: theme === 'epic' ? 'stereo_doubling' : 'solo',
      vocalBalance: theme === 'emotional' ? 86 : 82,
      vocalEntryDelaySec: 0.85,
      vocalFxSend: theme === 'emotional' ? 138 : 126,
    },
  };
}

export async function getStudioStepAiAdvice(
  step: StudioAdvisorStep,
  context: StudioAdvisorContext
): Promise<StudioStepAiAdvice> {
  const fallback = buildFallbackAdvice(step, context);

  if (!isGeminiConfigured() || process.env.SHEELATI_AUDIO_TEST_MODE === '1') {
    return fallback;
  }

  try {

    const stepDescriptionMap: Record<StudioAdvisorStep, string> = {
      1: 'الخطوة 1: اختيار المقام العربي، السرعة BPM، خامة الآلة الرئيسية، ورسم لحن خليجي من 16 خطوة (درجات المقام 0..7 أو -1 للسكتة).',
      2: 'الخطوة 2: اختيار الإيقاع الخليجي الأنسب وضبط شبكة الإيقاع ذات الـ 16 خطوة (dum, tak, claps, oud).',
      3: 'الخطوة 3: اختيار الآلات الموسيقية وتوازن مستويات الصوت والـ Pan الستيريو ومساحة الصدى والـ Reverb الفاخر.',
      4: 'الخطوة 4: الماسترينج النهائي للحن (3-Band EQ وفلتر الصدى والتدرج Fade) لتجهيز مساحة نظيفة لصوت الفنان.',
      5: 'الخطوة 5: اختيار البصمة الصوتية الأنسب للفنان من القائمة المتاحة وضبط التوازن الصوتي ونمط التضعيف وتشكيل الكلمات.',
    };

    const prompt = `أنت مدير فني وموزع موسيقي سعودي خبير في إنتاج الشيلات الخليجية (السامري، العرضة، الهجيني، الخبيتي، العدني، الزفات).
المطلوب تقديم توصية عملية دقيقة لـ ${stepDescriptionMap[step]}

سياق المشروع الحالي:
- العنوان: ${context.title || 'شيلة جديدة'}
- الأبيات: ${(context.lyrics || '').slice(0, 600)}
- المقام الحالي: ${context.maqam || 'bayati'}
- اللون الإقليمي: ${context.regionalStyle || 'najdi'}
- السرعة الحالية: ${context.bpm || 96} BPM
- الإيقاع الحالي: ${context.rhythmId || 'samri'}
- بدون موسيقى: ${context.noMusic ? 'نعم' : 'لا'}

قيود القيم الصالحة:
- المقامات المتاحة فقط: ${VALID_MAQAMS.join(', ')}
- الإيقاعات المتاحة فقط: ${VALID_RHYTHMS.join(', ')}
- خامات اللحن المتاحة: ${VALID_TIMBRES.join(', ')}
- قاعات الصدى المتاحة: ${VALID_REVERB_TYPES.join(', ')}
- أوضاع الصدى Echo: ${VALID_ECHO_MODES.join(', ')}
- البصمات الصوتية النشطة فقط: ${ACTIVE_SOLO_VOICE_IDS.join(', ')}
- أنماط الأداء الصوتي: ${VALID_VOCAL_PERF.join(', ')}

أرجع JSON مطابقاً للمخطط فقط، مع نصائح عربية موجزة ومباشرة بدون حشو.`;

    const baseProps = {
      headlineAr: { type: 'string' },
      rationaleAr: { type: 'string' },
      tipsAr: { type: 'array', items: { type: 'string' } },
    };

    const stepSchemaProperties: Record<StudioAdvisorStep, Record<string, unknown>> = {
      1: {
        ...baseProps,
        maqam: { type: 'string' },
        regionalStyle: { type: 'string' },
        bpm: { type: 'integer' },
        variant: { type: 'string' },
        leadTimbre: { type: 'string' },
        melodyPattern: { type: 'array', items: { type: 'integer' } },
      },
      2: {
        ...baseProps,
        rhythmId: { type: 'string' },
        bpm: { type: 'integer' },
        dum: { type: 'array', items: { type: 'integer' } },
        tak: { type: 'array', items: { type: 'integer' } },
        claps: { type: 'array', items: { type: 'integer' } },
        oud: { type: 'array', items: { type: 'integer' } },
      },
      3: {
        ...baseProps,
        noMusic: { type: 'boolean' },
        reverbType: { type: 'string' },
        reverb: { type: 'integer' },
        reverbDecaySec: { type: 'number' },
        reverbShimmer: { type: 'integer' },
        echo: { type: 'integer' },
        echoMode: { type: 'string' },
        echoSync: { type: 'string' },
        stereoWidth: { type: 'integer' },
        leadVol: { type: 'integer' },
        oudVol: { type: 'integer' },
        dafVol: { type: 'integer' },
        clapsVol: { type: 'integer' },
        stringsVol: { type: 'integer' },
        bassVol: { type: 'integer' },
      },
      4: {
        ...baseProps,
        eqLowDb: { type: 'number' },
        eqMidDb: { type: 'number' },
        eqHighDb: { type: 'number' },
        reverbLowCutHz: { type: 'integer' },
        vocalFxSend: { type: 'integer' },
        fadeInSec: { type: 'number' },
        fadeOutSec: { type: 'number' },
      },
      5: {
        ...baseProps,
        voiceProfileId: { type: 'string' },
        vocalPerformanceType: { type: 'string' },
        vocalBalance: { type: 'integer' },
        vocalEntryDelaySec: { type: 'number' },
        vocalFxSend: { type: 'integer' },
        tashkeelLyrics: { type: 'string' },
      },
    };

    const { data: parsed } = await createStructuredJsonInteraction<Record<string, unknown>>({
      prompt,
      thinkingLevel: 'low',
      timeoutMs: 12_000,
      schema: {
        type: 'object',
        properties: stepSchemaProperties[step],
        required: ['headlineAr', 'rationaleAr', 'tipsAr'],
      },
    });
    const headlineAr =
      typeof parsed.headlineAr === 'string' && parsed.headlineAr.trim()
        ? parsed.headlineAr.trim()
        : fallback.headlineAr;
    const rationaleAr =
      typeof parsed.rationaleAr === 'string' && parsed.rationaleAr.trim()
        ? parsed.rationaleAr.trim()
        : fallback.rationaleAr;
    const tipsAr =
      Array.isArray(parsed.tipsAr) && parsed.tipsAr.length > 0
        ? parsed.tipsAr.map((t) => String(t)).slice(0, 3)
        : fallback.tipsAr;

    let patch: Record<string, unknown> = { ...fallback.patch };

    if (step === 1) {
      const fb = fallback.patch as Record<string, unknown>;
      const maqam = VALID_MAQAMS.includes(parsed.maqam as (typeof VALID_MAQAMS)[number])
        ? String(parsed.maqam)
        : String(fb.maqam);
      const variant = ['A', 'B', 'C'].includes(String(parsed.variant))
        ? String(parsed.variant)
        : String(fb.variant);
      const leadTimbre = VALID_TIMBRES.includes(
        parsed.leadTimbre as (typeof VALID_TIMBRES)[number]
      )
        ? String(parsed.leadTimbre)
        : String(fb.leadTimbre);
      patch = {
        ...fb,
        maqam,
        regionalStyle:
          typeof parsed.regionalStyle === 'string' && parsed.regionalStyle.trim()
            ? parsed.regionalStyle.trim()
            : fb.regionalStyle,
        bpm: Math.round(clamp(parsed.bpm, 70, 145, Number(fb.bpm) || 96)),
        variant,
        leadTimbre,
        melodyPattern: sanitizeMelodyArray(parsed.melodyPattern, fb.melodyPattern as number[]),
      };
    } else if (step === 2) {
      const fb = fallback.patch as {
        rhythmId: string;
        bpm: number;
        rhythmGrid: { dum: number[]; tak: number[]; claps: number[]; oud: number[] };
      };
      const rhythmId = VALID_RHYTHMS.includes(
        parsed.rhythmId as (typeof VALID_RHYTHMS)[number]
      )
        ? String(parsed.rhythmId)
        : fb.rhythmId;
      patch = {
        rhythmId,
        bpm: Math.round(clamp(parsed.bpm, 70, 145, fb.bpm)),
        rhythmGrid: {
          dum: sanitizeBinaryGridRow(parsed.dum, fb.rhythmGrid.dum),
          tak: sanitizeBinaryGridRow(parsed.tak, fb.rhythmGrid.tak),
          claps: sanitizeBinaryGridRow(parsed.claps, fb.rhythmGrid.claps),
          oud: sanitizeBinaryGridRow(parsed.oud, fb.rhythmGrid.oud),
        },
      };
    } else if (step === 3) {
      const fb = fallback.patch as Record<string, unknown>;
      const fbCh = fb.channels as Record<
        string,
        { volume: number; pan: number; muted: boolean; solo: boolean }
      >;
      patch = {
        noMusic: typeof parsed.noMusic === 'boolean' ? parsed.noMusic : Boolean(fb.noMusic),
        reverbType: VALID_REVERB_TYPES.includes(
          parsed.reverbType as (typeof VALID_REVERB_TYPES)[number]
        )
          ? String(parsed.reverbType)
          : String(fb.reverbType),
        reverb: Math.round(clamp(parsed.reverb, 10, 75, Number(fb.reverb) || 44)),
        reverbDecaySec: Number(clamp(parsed.reverbDecaySec, 1.0, 5.4, Number(fb.reverbDecaySec) || 3.0).toFixed(1)),
        reverbShimmer: Math.round(clamp(parsed.reverbShimmer, 0, 65, Number(fb.reverbShimmer) || 24)),
        echo: Math.round(clamp(parsed.echo, 0, 55, Number(fb.echo) || 26)),
        echoMode: VALID_ECHO_MODES.includes(
          parsed.echoMode as (typeof VALID_ECHO_MODES)[number]
        )
          ? String(parsed.echoMode)
          : String(fb.echoMode),
        echoSync: VALID_ECHO_SYNCS.includes(
          parsed.echoSync as (typeof VALID_ECHO_SYNCS)[number]
        )
          ? String(parsed.echoSync)
          : String(fb.echoSync),
        stereoWidth: Math.round(clamp(parsed.stereoWidth, 50, 100, Number(fb.stereoWidth) || 84)),
        channels: {
          lead: { ...fbCh.lead, volume: Math.round(clamp(parsed.leadVol, 40, 100, fbCh.lead.volume)) },
          oud: { ...fbCh.oud, volume: Math.round(clamp(parsed.oudVol, 0, 100, fbCh.oud.volume)) },
          daf: { ...fbCh.daf, volume: Math.round(clamp(parsed.dafVol, 0, 100, fbCh.daf.volume)) },
          claps: { ...fbCh.claps, volume: Math.round(clamp(parsed.clapsVol, 0, 100, fbCh.claps.volume)) },
          strings: { ...fbCh.strings, volume: Math.round(clamp(parsed.stringsVol, 0, 100, fbCh.strings.volume)) },
          bass: { ...fbCh.bass, volume: Math.round(clamp(parsed.bassVol, 0, 100, fbCh.bass.volume)) },
        },
      };
    } else if (step === 4) {
      const fb = fallback.patch as Record<string, unknown>;
      patch = {
        eqLowDb: Number(clamp(parsed.eqLowDb, -6, 6, Number(fb.eqLowDb) || 1.5).toFixed(1)),
        eqMidDb: Number(clamp(parsed.eqMidDb, -6, 6, Number(fb.eqMidDb) || -1).toFixed(1)),
        eqHighDb: Number(clamp(parsed.eqHighDb, -6, 6, Number(fb.eqHighDb) || 1.5).toFixed(1)),
        reverbLowCutHz: Math.round(clamp(parsed.reverbLowCutHz, 120, 360, Number(fb.reverbLowCutHz) || 210)),
        vocalFxSend: Math.round(clamp(parsed.vocalFxSend, 80, 145, Number(fb.vocalFxSend) || 128)),
        fadeInSec: Number(clamp(parsed.fadeInSec, 0.2, 2.5, Number(fb.fadeInSec) || 0.4).toFixed(1)),
        fadeOutSec: Number(clamp(parsed.fadeOutSec, 0.4, 3.0, Number(fb.fadeOutSec) || 1.2).toFixed(1)),
      };
    } else if (step === 5) {
      const fb = fallback.patch as Record<string, unknown>;
      const voiceProfileId = ACTIVE_SOLO_VOICE_IDS.includes(String(parsed.voiceProfileId))
        ? String(parsed.voiceProfileId)
        : String(fb.voiceProfileId);
      const vocalPerformanceType = VALID_VOCAL_PERF.includes(
        parsed.vocalPerformanceType as (typeof VALID_VOCAL_PERF)[number]
      )
        ? String(parsed.vocalPerformanceType)
        : String(fb.vocalPerformanceType);
      patch = {
        voiceProfileId,
        vocalPerformanceType,
        vocalBalance: Math.round(clamp(parsed.vocalBalance, 60, 96, Number(fb.vocalBalance) || 82)),
        vocalEntryDelaySec: Number(
          clamp(parsed.vocalEntryDelaySec, 0.4, 2.5, Number(fb.vocalEntryDelaySec) || 0.85).toFixed(2)
        ),
        vocalFxSend: Math.round(clamp(parsed.vocalFxSend, 90, 145, Number(fb.vocalFxSend) || 126)),
        ...(typeof parsed.tashkeelLyrics === 'string' && parsed.tashkeelLyrics.trim().length >= 8
          ? { tashkeelLyrics: parsed.tashkeelLyrics.trim() }
          : {}),
      };
    }

    return {
      step,
      source: 'gemini',
      headlineAr,
      rationaleAr,
      tipsAr,
      patch,
    };
  } catch {
    return fallback;
  }
}
