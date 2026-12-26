import { createPersistentSingletonStore } from '../../services/persistentStore';
import { ElevenLabsMusicAdapter } from './elevenLabsMusicAdapter';
import { GoogleLyria3Adapter } from './googleLyria3Adapter';
import { GoogleLyria4Adapter } from './googleLyria4Adapter';
import { SheelatiHybridAdapter } from './sheelatiHybridAdapter';
import { MusicProviderAdapter, ProviderComparisonRow } from './types';

const adapters: Record<string, MusicProviderAdapter> = {
  google_lyria_4: new GoogleLyria4Adapter(),
  google_lyria_3: new GoogleLyria3Adapter(),
  elevenlabs_music: new ElevenLabsMusicAdapter(),
  sheelati_hybrid_vocal_dsp: new SheelatiHybridAdapter(),
};

/**
 * Verified Multi-Provider Full Song Generation Comparison Matrix (2026).
 * Strictly distinguishes true AI Full Song Generation providers from legacy TTS/DSP previews
 * and documents why consumer-only platforms (Suno, Udio, MiniMax new API) are rejected.
 */
export const PROVIDER_COMPARISON_MATRIX: ProviderComparisonRow[] = [
  {
    providerId: 'google_lyria_4',
    name: 'Google Lyria 4 (lyria-4 · Interactions API)',
    statusTag: 'recommended_primary',
    statusLabelAr: 'المزود الرئيسي الموصى به للغناء الحقيقي (جاهز وبانتظار التفعيل المدفوع)',
    arabicVocalSupport: 'نعم — غناء فعلي متكامل (صوت مغنٍ + لحن + تنفس وتعبير + توزيع) بالعربية',
    gulfDialectSupport: 'تقريبي قابل للضبط عبر التشكيل والتوجيه الصوتي والتنقيح متعدد الجولات',
    customArabicLyrics: 'نعم — يغني الكلمات العربية المخصصة والمهيكلة بالمقاطع واللازمة',
    saudiShaylaSupport: 'جيد عبر هندسة الموجهات الخليجية وتنقيح المقاطع (يُختبر سمعياً قبل الإطلاق التجاري)',
    traditionalPercussion: 'تقريبي متقدم عبر الوصف الموسيقي + يدعم مرجعاً آلياً (Instrumental Audio Reference)',
    musicalStyleControl: 'تحكم نصي شامل + تعديل متعدد الجولات عبر previous_interaction_id',
    vocalStyleControl: 'وصف صوتي دقيق + الحفاظ على هوية المغني عبر جولات التعديل المتتابعة',
    sectionRegenerationSupport: 'نعم — تعديل مقطع بالوقت (Inpainting)، تمديد الأغنية (Outpainting)، وعزل/تبديل مسار آلي (Single-Stem)',
    multiVersionSupport: 'نعم — ٣ تصورات غنائية متمايزة فعلياً (A/B/C) لحناً وأداءً وتوزيعاً',
    outputDuration: '٤٥ ثانية حتى ٥ دقائق كاملة',
    audioQuality: 'MP3 أو WAV استوديوي عالي الجودة + علامة SynthID المائية',
    commercialLicensing: 'مسموح تجارياً ضمن خطة Gemini API / Google Cloud المدفوعة (مع منع تقليد الفنانين)',
    apiAvailability: 'متاح رسمياً عبر SDK @google/genai (^3.9.0 المثبّت حالياً) على v1beta',
    apiPricing: '~$0.10 لكل طلب توليد أو جولة تعديل (~$0.30 لثلاثة تصورات A/B/C)',
    generationSpeed: '20–60 ثانية للأغنية الكاملة',
    usageRestrictions: 'لا توجد طبقة مجانية؛ يتطلب مفتاحاً مدفوعاً؛ يمنع تقليد الفنانين الحقيقيين أو رفع مقاطع غنائية كمرجع',
    officialDocsUrl: 'https://ai.google.dev/gemini-api/docs/music-generation',
    requiredCredentials: 'GEMINI_API_KEY مدفوع + تفعيل LYRIA_4_PAID_ENABLED=true',
  },
  {
    providerId: 'google_lyria_3',
    name: 'Google Lyria 3.5 / 3 Pro (lyria-3.5 / clip)',
    statusTag: 'recommended_paid',
    statusLabelAr: 'المزود الاحتياطي الأول (معاينات سريعة 30ث + موسيقى من الصور)',
    arabicVocalSupport: 'نعم — غناء عربي كامل في جولة توليد واحدة عبر Gemini Interactions API',
    gulfDialectSupport: 'تقريبي عبر التوجيه النصي والتشكيل فقط (بدون جولات تنقيح)',
    customArabicLyrics: 'نعم — يدعم الكلمات العربية المخصصة',
    saudiShaylaSupport: 'متوسط إلى جيد عبر هندسة الموجهات الخليجية',
    traditionalPercussion: 'تقريبي عبر الوصف الموسيقي (الدف، الطار، الصفقة، العرضة)',
    musicalStyleControl: 'توجيه نصي + يدعم إدخال صورة لإنتاج موسيقى (Image-to-Music)',
    vocalStyleControl: 'توجيه نصي لطابع الصوت (بدون تثبيت Voice ID عبر الجلسات)',
    sectionRegenerationSupport: 'لا — توليد أحادي الجولة فقط',
    multiVersionSupport: 'نعم — عبر ٣ طلبات مستقلة A/B/C',
    outputDuration: '٣٠ ثانية (clip) حتى ~٣ دقائق (lyria-3.5)',
    audioQuality: '48 kHz Stereo MP3 + علامة SynthID المائية',
    commercialLicensing: 'مسموح تجارياً على خطة Gemini API المدفوعة',
    apiAvailability: 'متاح رسمياً عبر SDK @google/genai المثبّت حالياً',
    apiPricing: '~$0.04 لمقطع 30ث · ~$0.08–$0.21 للأغنية الكاملة',
    generationSpeed: '10–30 ثانية',
    usageRestrictions: 'أحادي الجولة؛ يمنع تقليد الفنانين الحقيقيين',
    officialDocsUrl: 'https://ai.google.dev/gemini-api/docs/music-generation',
    requiredCredentials: 'GEMINI_API_KEY مدفوع + تفعيل LYRIA_PAID_ENABLED=true',
  },
  {
    providerId: 'elevenlabs_music',
    name: 'ElevenLabs Music API (music_v2)',
    statusTag: 'commercial_backup',
    statusLabelAr: 'المزود الاحتياطي الثاني (حقوق تجارية مرخصة ونسخ آلية ممتازة)',
    arabicVocalSupport: 'محدود/تقريبي — اللغات الغنائية المحسّنة رسمياً هي en/es/de/ja فقط (العربية خارج المجموعة المحسّنة)',
    gulfDialectSupport: 'ضعيف إلى تقريبي عبر التوجيه النصي (تتطلب اختباراً قبل الاعتماد التجاري العربي)',
    customArabicLyrics: 'نعم — يدعم الكلمات وخطط المقاطع (composition_plan)',
    saudiShaylaSupport: 'تقريبي — الأنسب كاحتياطي أو لإنتاج نسخ آلية مرخصة (force_instrumental)',
    traditionalPercussion: 'تقريبي عبر الوصف الموسيقي',
    musicalStyleControl: 'تحكم رقمي مباشر بالمدة (music_length_ms) وخيار force_instrumental',
    vocalStyleControl: 'توجيه نصي لطابع الصوت',
    sectionRegenerationSupport: 'محدود — عبر تعديل خطة المقاطع وإعادة التوليد الكامل',
    multiVersionSupport: 'نعم — عبر ٣ طلبات مستقلة',
    outputDuration: '٣ ثوانٍ حتى ١٠ دقائق',
    audioQuality: '44.1 kHz Stereo MP3 عالية الجودة',
    commercialLicensing: 'حقوق تجارية واضحة في الخطط المدفوعة (Starter+) على كتالوجات مرخصة (Merlin/Kobalt)',
    apiAvailability: 'متاح رسمياً عبر REST API وSDK رسمي للخدمة الذاتية',
    apiPricing: '~$0.15 للدقيقة (~$0.08 لـ 30ث · ~$0.45 لـ 3 دقائق) + اشتراك Starter من $6/شهر',
    generationSpeed: '15–40 ثانية',
    usageRestrictions: 'الخطة المجانية غير تجارية؛ النطق الخليجي غير مضمون رسمياً',
    officialDocsUrl: 'https://elevenlabs.io/docs/api-reference/music/compose',
    requiredCredentials: 'ELEVENLABS_API_KEY + تفعيل ELEVENLABS_PAID_ENABLED=true',
  },
  {
    providerId: 'minimax_music',
    name: 'MiniMax Music (Music-3.0)',
    statusTag: 'aggregator_only',
    statusLabelAr: 'غير معتمد كمزود رئيسي (أوقف API الجديد للمطورين)',
    arabicVocalSupport: 'متوسط إلى محدود (الأولوية للإنجليزية والصينية واللغات الآسيوية)',
    gulfDialectSupport: 'ضعيف وغير متسق نطقياً في النبطي والخليجي',
    customArabicLyrics: 'نعم في الويب/الأوزان المفتوحة (حتى ٣٥٠٠ حرف)',
    saudiShaylaSupport: 'محدود',
    traditionalPercussion: 'تقريبي عبر الموجه',
    musicalStyleControl: 'موجه نصي + وسوم مقاطع [Verse]/[Chorus]',
    vocalStyleControl: 'محدود في API الوسيط',
    sectionRegenerationSupport: 'محدود جداً',
    multiVersionSupport: 'عبر طلبات متعددة',
    outputDuration: 'حتى ٣–٤ دقائق',
    audioQuality: '44.1 kHz MP3',
    commercialLicensing: 'مرتبط باشتراكات الويب أو رخصة الأوزان المفتوحة؛ API المباشر متوقف للمطورين الجدد',
    apiAvailability: 'متوقف للتسجيل الجديد — يتطلب وسطاء سحابيين أو استضافة ذاتية للأوزان المفتوحة',
    apiPricing: '~$0.15 للأغنية عبر الرصيد/الوسطاء',
    generationSpeed: '25–60 ثانية',
    usageRestrictions: 'عدم توفر API مباشر للمطورين الجدد وضعف النطق الخليجي',
    officialDocsUrl: 'https://www.minimax.io/platform',
    requiredCredentials: 'غير معتمد للدمج المباشر حالياً',
  },
  {
    providerId: 'suno',
    name: 'Suno (تطبيق مستهلك / شراكات مغلقة)',
    statusTag: 'unavailable_for_saas',
    statusLabelAr: 'مرفوض للدمج البرمجي — لا يوجد API عام تجاري',
    arabicVocalSupport: 'جيد جداً في تطبيق الويب فقط (بدون API عام)',
    gulfDialectSupport: 'غير متاح عبر API رسمي مرخص',
    customArabicLyrics: 'في تطبيق الويب فقط',
    saudiShaylaSupport: 'في الويب فقط',
    traditionalPercussion: 'في الويب فقط',
    musicalStyleControl: 'واجهة الويب فقط',
    vocalStyleControl: 'واجهة الويب فقط',
    sectionRegenerationSupport: 'في تطبيق الويب فقط (غير متاح برمجياً)',
    multiVersionSupport: 'في تطبيق الويب فقط',
    outputDuration: 'حتى ٤ دقائق في الويب',
    audioQuality: 'MP3 / WAV في الويب',
    commercialLicensing: 'خطط الأفراد لا تمنح ترخيص إعادة بيع SaaS عبر API؛ يتطلب عقد شراكة مغلق عبر platform.suno.com',
    apiAvailability: 'لا يوجد API عام رسمي — الواجهات الوسيطة غير الرسمية تخالف شروط الخدمة ومرفوضة',
    apiPricing: 'غير معلن (شراكات مؤسسية فقط)',
    generationSpeed: '20–45 ثانية',
    usageRestrictions: 'استخدام الوسطاء غير الرسميين يعرض التطبيق للإيقاف والمخاطر القانونية',
    officialDocsUrl: 'https://platform.suno.com',
    requiredCredentials: 'عقد شراكة مؤسسي معتمد مع Suno (غير متاح للخدمة الذاتية)',
  },
  {
    providerId: 'udio',
    name: 'Udio (تطبيق مستهلك فقط)',
    statusTag: 'unavailable_for_saas',
    statusLabelAr: 'مرفوض — لا يوجد Developer API رسمي',
    arabicVocalSupport: 'محدود عبر تطبيق الويب فقط',
    gulfDialectSupport: 'ضعيف وغير متاح عبر API',
    customArabicLyrics: 'في الويب فقط',
    saudiShaylaSupport: 'ضعيف إلى متوسط',
    traditionalPercussion: 'في الويب فقط',
    musicalStyleControl: 'في الويب فقط',
    vocalStyleControl: 'في الويب فقط',
    sectionRegenerationSupport: 'غير متاح برمجياً',
    multiVersionSupport: 'في الويب فقط',
    outputDuration: '32 ثانية – 2 دقيقة',
    audioQuality: 'MP3 / WAV في الويب',
    commercialLicensing: 'قيود صارمة على التصدير وإعادة التوزيع التجاري عبر SaaS',
    apiAvailability: 'لا يوجد Developer API عام رسمي',
    apiPricing: 'غير متاح للـ API',
    generationSpeed: '30–60 ثانية',
    usageRestrictions: 'يحظر الواجهات غير الرسمية وإعادة التوزيع التجاري',
    officialDocsUrl: 'https://www.udio.com/terms-of-service',
    requiredCredentials: 'غير متاح',
  },
  {
    providerId: 'sheelati_hybrid_vocal_dsp',
    name: 'Sheelati Hybrid Preview (إلقاء شعري TTS + توزيع DSP — ليس غناءً حقيقياً)',
    statusTag: 'active_hybrid_baseline',
    statusLabelAr: 'معزول كمحرك معاينة وتوزيع فقط (ليس غناءً لحنياً حقيقياً)',
    arabicVocalSupport: 'إلقاء شعري عربي (Spoken Poetry TTS) — يُصنّف بصرامة كـ spoken_poetry_tts وليس غناءً',
    gulfDialectSupport: 'جيد للإلقاء الشعري بالتشكيل فقط',
    customArabicLyrics: 'نعم — يقرأ الكلمات الأصلية دون اختصار',
    saudiShaylaSupport: 'تحكم مباشر بـ ١٢ إيقاعاً خليجياً و٧ مقامات ربع تون للآلات الخلفية فقط',
    traditionalPercussion: 'تحكم رقمي مباشر 100% (دف، طار، صفقة، عرضة، سامري، خطوة)',
    musicalStyleControl: 'تحكم رقمي مباشر بالآلات والمقام والـ BPM للموسيقى الخلفية',
    vocalStyleControl: 'إلقاء شعري فردي مع مؤثر تضعيف ستيريو فقط (ليس كورالاً حقيقياً)',
    sectionRegenerationSupport: 'إعادة توليد فورية للتوزيع الآلي فقط',
    multiVersionSupport: 'نعم — ٣ توزيعات معاينة A/B/C',
    outputDuration: '18–45 ثانية',
    audioQuality: '44.1 kHz / 48 kHz Stereo WAV',
    commercialLicensing: 'تشغيل داخلي للمعاينة الآلية والاختبار',
    apiAvailability: 'مفعّل للمعاينة فقط — معزول تماماً عن مسار الغناء الحقيقي',
    apiPricing: '~$0.002 للمعاينة التجريبية',
    generationSpeed: '3–8 ثوانٍ',
    usageRestrictions: 'ممنوع تماماً تقديمه أو وسمه كغناء حقيقي — محجوز للمعاينة التوزيعية والاختبارات',
    officialDocsUrl: 'https://ai.google.dev/gemini-api/docs/speech-generation',
    requiredCredentials: 'مُهيأ للمعاينة التجريبية فقط',
  },
];

const registryConfigStore = createPersistentSingletonStore<{
  activeProviderId: string;
  primarySingingProviderId: string;
  fallbackSingingProviderIds: string[];
  providerEnabledMap: Record<string, boolean>;
}>('music_provider_registry', {
  activeProviderId: 'sheelati_hybrid_vocal_dsp',
  primarySingingProviderId: 'google_lyria_4',
  fallbackSingingProviderIds: ['google_lyria_3', 'elevenlabs_music'],
  providerEnabledMap: {
    google_lyria_4: false,
    google_lyria_3: false,
    elevenlabs_music: false,
    sheelati_hybrid_vocal_dsp: true,
  },
});

export function getAllProviderAdapters(): MusicProviderAdapter[] {
  return Object.values(adapters);
}

export function getProviderAdapter(providerId: string): MusicProviderAdapter | null {
  return adapters[providerId] || null;
}

/**
 * Resolves the highest-priority configured TRUE SINGING provider (Lyria 4 -> Lyria 3.5 -> ElevenLabs).
 * Returns null when NO paid true-singing provider is approved/configured yet.
 * NEVER silently returns the TTS hybrid adapter when true singing is explicitly requested!
 */
export function resolveConfiguredTrueSingingAdapter(
  preferredProviderId?: string
): MusicProviderAdapter | null {
  const cfg = registryConfigStore.get();
  const order = [
    preferredProviderId,
    cfg.primarySingingProviderId || 'google_lyria_4',
    ...(cfg.fallbackSingingProviderIds || ['google_lyria_3', 'elevenlabs_music']),
  ].filter((id): id is string => Boolean(id));

  const seen = new Set<string>();
  for (const id of order) {
    if (seen.has(id)) continue;
    seen.add(id);
    const adapter = adapters[id];
    if (
      adapter &&
      adapter.getCapabilities().supportsTrueMelodicSinging &&
      adapter.isConfigured()
    ) {
      return adapter;
    }
  }
  return null;
}

export function getActiveMusicAdapter(): MusicProviderAdapter {
  const cfg = registryConfigStore.get();
  const candidate = adapters[cfg.activeProviderId];
  if (candidate && cfg.providerEnabledMap[cfg.activeProviderId] && candidate.isConfigured()) {
    return candidate;
  }
  return adapters.sheelati_hybrid_vocal_dsp;
}

export function getActiveProviderId(): string {
  return getActiveMusicAdapter().id;
}

export function setActiveProviderId(providerId: string): { ok: boolean; error?: string; activeId: string } {
  const adapter = adapters[providerId];
  if (!adapter) {
    return { ok: false, error: 'مزود الموسيقى المطلوب غير مسجل في النظام.', activeId: getActiveProviderId() };
  }
  if (!adapter.isConfigured()) {
    const envHint =
      providerId === 'google_lyria_4'
        ? 'GEMINI_API_KEY مدفوع + LYRIA_4_PAID_ENABLED=true'
        : providerId === 'google_lyria_3'
        ? 'GEMINI_API_KEY مدفوع + LYRIA_PAID_ENABLED=true'
        : 'ELEVENLABS_API_KEY + ELEVENLABS_PAID_ENABLED=true';
    return {
      ok: false,
      error: `يتطلب تفعيل ${adapter.name} موافقة صريحة وتهيئة (${envHint}) على الخادم.`,
      activeId: getActiveProviderId(),
    };
  }
  const cfg = registryConfigStore.get();
  registryConfigStore.set({
    ...cfg,
    activeProviderId: providerId,
    providerEnabledMap: { ...cfg.providerEnabledMap, [providerId]: true },
  });
  return { ok: true, activeId: providerId };
}

export function setProviderEnabled(providerId: string, enabled: boolean): { ok: boolean; error?: string } {
  if (!adapters[providerId]) {
    return { ok: false, error: 'مزود غير معروف.' };
  }
  if (enabled && !adapters[providerId].isConfigured()) {
    return {
      ok: false,
      error: `لا يمكن تفعيل ${adapters[providerId].name} قبل تهيئة مفاتيح API المدفوعة والموافقة الصريحة على الخادم.`,
    };
  }
  const cfg = registryConfigStore.get();
  if (!enabled && providerId === 'sheelati_hybrid_vocal_dsp' && cfg.activeProviderId === providerId) {
    return { ok: false, error: 'لا يمكن تعطيل المحرك الهجين ما لم يتم تفعيل مزود غناء بديل مهيأ.' };
  }
  const nextMap = { ...cfg.providerEnabledMap, [providerId]: enabled };
  const nextActive =
    !enabled && cfg.activeProviderId === providerId
      ? 'sheelati_hybrid_vocal_dsp'
      : cfg.activeProviderId;
  registryConfigStore.set({
    ...cfg,
    activeProviderId: nextActive,
    providerEnabledMap: nextMap,
  });
  return { ok: true };
}

export function getProviderRegistryState(options?: { includeInternalCredentials?: boolean }) {
  const includeInternal = Boolean(options?.includeInternalCredentials);
  const cfg = registryConfigStore.get();
  const currentActive = getActiveProviderId();
  const activeSinging = resolveConfiguredTrueSingingAdapter();

  return {
    activeProviderId: currentActive,
    primarySingingProviderId: cfg.primarySingingProviderId || 'google_lyria_4',
    fallbackSingingProviderIds: cfg.fallbackSingingProviderIds || ['google_lyria_3', 'elevenlabs_music'],
    trueSingingReady: Boolean(activeSinging),
    activeTrueSingingProviderId: activeSinging?.id || null,
    providers: Object.values(adapters).map((adapter) => {
      const caps = adapter.getCapabilities();
      if (includeInternal) {
        return {
          ...caps,
          enabled: Boolean(cfg.providerEnabledMap[adapter.id]),
          isActive: adapter.id === currentActive,
        };
      }
      const { isConfigured: _redacted, ...publicCaps } = caps;
      return {
        ...publicCaps,
        readyForLiveGeneration: caps.isConfigured,
        enabled: Boolean(cfg.providerEnabledMap[adapter.id]),
        isActive: adapter.id === currentActive,
      };
    }),
    comparisonMatrix: PROVIDER_COMPARISON_MATRIX.map((row) =>
      includeInternal
        ? row
        : {
            ...row,
            requiredCredentials: 'محمي ومقتصر على مدراء النظام',
          }
    ),
  };
}
