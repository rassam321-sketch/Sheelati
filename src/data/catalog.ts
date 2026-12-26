import { PlatformSettings, PricingConfig, VoiceProfileConfig } from '../types/sheelati';

export const ASSETS = {
  heroStudio: '/src/assets/images/suno_hero_gulf_studio_1797107732162.jpg',
  heroLegacyStudio: '/src/assets/images/hero_saudi_studio_1797010768338.jpg',
  traditionalNajdi: '/src/assets/images/showcase_traditional_najdi_1797010771423.jpg',
  modernGulf: '/src/assets/images/showcase_modern_gulf_1797010770206.jpg',
  videoPreview: '/src/assets/images/video_studio_preview_1797010770519.jpg',
  coverNajdiPride: '/src/assets/images/cover_najdi_pride_1797107733618.jpg',
  coverArdahDrums: '/src/assets/images/cover_ardah_drums_1797107736127.jpg',
  coverSamriNight: '/src/assets/images/cover_samri_night_1797107734889.jpg',
  coverRoyalZaffa: '/src/assets/images/cover_royal_zaffa_1797107737220.jpg',
  coverModernOud: '/src/assets/images/cover_modern_oud_1797107736071.jpg',
};

export const ALBUM_COVERS = [
  ASSETS.coverNajdiPride,
  ASSETS.coverArdahDrums,
  ASSETS.coverSamriNight,
  ASSETS.coverRoyalZaffa,
  ASSETS.coverModernOud,
];

export function getCoverForTrack(seed: string, styleHint?: string): string {
  const hint = `${seed} ${styleHint || ''}`.toLowerCase();
  if (hint.includes('ardah') || hint.includes('energetic') || hint.includes('tribal') || hint.includes('national')) {
    return ASSETS.coverArdahDrums;
  }
  if (hint.includes('wedding') || hint.includes('zaffa') || hint.includes('graduation')) {
    return ASSETS.coverRoyalZaffa;
  }
  if (hint.includes('samri') || hint.includes('emotional') || hint.includes('elegy') || hint.includes('saba')) {
    return ASSETS.coverSamriNight;
  }
  if (hint.includes('modern') || hint.includes('khaleeji') || hint.includes('oud') || hint.includes('kurd')) {
    return ASSETS.coverModernOud;
  }
  if (hint.includes('najdi') || hint.includes('praise') || hint.includes('welcoming')) {
    return ASSETS.coverNajdiPride;
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return ALBUM_COVERS[hash % ALBUM_COVERS.length];
}


export interface CategoryItem {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  icon: string;
  defaultBpm: number;
  defaultMaqam: string;
  defaultStyle: string;
}

export const SHAYLA_CATEGORIES: CategoryItem[] = [
  {
    id: 'energetic',
    nameAr: 'شيلة حماسية',
    nameEn: 'Energetic Shayla',
    descAr: 'إيقاع متصاعد وحماس قوي للمناسبات والفعاليات الكبرى',
    descEn: 'High-energy rhythms for rallies, celebrations, and grand entrances',
    icon: 'Flame',
    defaultBpm: 122,
    defaultMaqam: 'hijaz',
    defaultStyle: 'ardah',
  },
  {
    id: 'praise',
    nameAr: 'شيلة مدح وفخر',
    nameEn: 'Pride & Praise',
    descAr: 'أداء فخم ووقور يبرز معاني الكرم والبطولة والمجد',
    descEn: 'Majestic delivery celebrating honor, hospitality, and legacy',
    icon: 'Crown',
    defaultBpm: 100,
    defaultMaqam: 'bayati',
    defaultStyle: 'najdi',
  },
  {
    id: 'wedding',
    nameAr: 'شيلة زواج وزفة',
    nameEn: 'Wedding & Zaffa',
    descAr: 'توزيع احتفالي راقٍ ومبهج لليالي الأفراح والزفات',
    descEn: 'Refined ceremonial arrangements crafted for weddings and Zaffa',
    icon: 'HeartHandshake',
    defaultBpm: 106,
    defaultMaqam: 'nahawand',
    defaultStyle: 'khaleeji',
  },
  {
    id: 'national',
    nameAr: 'شيلة وطنية',
    nameEn: 'National Anthem Style',
    descAr: 'ملحمية فخمة تعكس الفخر بالوطن والعرضة السعودية',
    descEn: 'Epic patriotic soundscapes inspired by Saudi Ardah heritage',
    icon: 'Flag',
    defaultBpm: 114,
    defaultMaqam: 'rast',
    defaultStyle: 'ardah',
  },
  {
    id: 'graduation',
    nameAr: 'شيلة تخرج ونجاح',
    nameEn: 'Graduation & Achievement',
    descAr: 'إيقاع مشرق ومبهج للاحتفاء بالخريجين والإنجازات',
    descEn: 'Uplifting melodic progressions for graduation and milestones',
    icon: 'GraduationCap',
    defaultBpm: 110,
    defaultMaqam: 'ajam',
    defaultStyle: 'modern',
  },
  {
    id: 'elegy',
    nameAr: 'شيلة رثاء وحزن',
    nameEn: 'Elegy & Reflection',
    descAr: 'أداء شجي هادئ بلمسة حزينة عميقة تحفظ وقار القصيدة',
    descEn: 'Somber, deeply expressive vocal performance with restrained rhythm',
    icon: 'Feather',
    defaultBpm: 76,
    defaultMaqam: 'saba',
    defaultStyle: 'samri',
  },
  {
    id: 'welcoming',
    nameAr: 'شيلة ترحيبية',
    nameEn: 'Welcoming Guests',
    descAr: 'نغمة ترحيبية دافئة وكريمة لاستقبال الضيوف والمجالس',
    descEn: 'Warm, hospitable Gulf rhythms for Majlis and VIP receptions',
    icon: 'HandHeart',
    defaultBpm: 98,
    defaultMaqam: 'bayati',
    defaultStyle: 'najdi',
  },
  {
    id: 'emotional',
    nameAr: 'شيلة عاطفية',
    nameEn: 'Emotional & Romantic',
    descAr: 'لحن عذب وإحساس شجي يعبر عن الشوق والمشاعر الصادقة',
    descEn: 'Tender melodic phrasing expressing longing and devotion',
    icon: 'MoonStar',
    defaultBpm: 86,
    defaultMaqam: 'kurd',
    defaultStyle: 'modern',
  },
  {
    id: 'tribal',
    nameAr: 'شيلة قبلية',
    nameEn: 'Heritage & Tribal',
    descAr: 'إيقاعات تراثية أصيلة مع كورال جماعي وصفقة متناغمة',
    descEn: 'Authentic heritage percussion with resonant group chorus response',
    icon: 'Shield',
    defaultBpm: 118,
    defaultMaqam: 'bayati',
    defaultStyle: 'folk',
  },
  {
    id: 'special',
    nameAr: 'شيلة مناسبات خاصة',
    nameEn: 'Private Occasions',
    descAr: 'إنتاج مخصص للإهداءات والمناسبات العائلية والخاصة',
    descEn: 'Bespoke production tailored for private family gifts and milestones',
    icon: 'Gift',
    defaultBpm: 96,
    defaultMaqam: 'rast',
    defaultStyle: 'khaleeji',
  },
  {
    id: 'no_music',
    nameAr: 'شيلة بدون موسيقى',
    nameEn: 'Vocal Only (No Music)',
    descAr: 'أداء صوتي نقي مع مؤثرات بشرية وإيقاعات صوتية فقط بدون آلات',
    descEn: 'Pure vocal performance with human chorus harmonies and zero instruments',
    icon: 'MicVocal',
    defaultBpm: 94,
    defaultMaqam: 'bayati',
    defaultStyle: 'najdi',
  },
];

export const REGIONAL_STYLES = [
  { id: 'najdi', nameAr: 'نجدي', nameEn: 'Najdi' },
  { id: 'samri', nameAr: 'سامري نجدي', nameEn: 'Najdi Samri' },
  { id: 'ardah', nameAr: 'عرضة نجدية', nameEn: 'Najdi Ardah' },
  { id: 'dosari', nameAr: 'دوسري', nameEn: 'Dosari' },
  { id: 'khobaiti', nameAr: 'خبيتي حجازي', nameEn: 'Hijazi Khobaiti' },
  { id: 'yanbawi', nameAr: 'ينبعاوي', nameEn: 'Yanbawi' },
  { id: 'hijazi', nameAr: 'حجازي', nameEn: 'Hijazi' },
  { id: 'janoubi', nameAr: 'خطوة جنوبية', nameEn: 'Southern Khatwah' },
  { id: 'khaleeji', nameAr: 'خليجي حديث', nameEn: 'Modern Khaleeji' },
  { id: 'adani', nameAr: 'عدني خليجي', nameEn: 'Gulf Adani' },
  { id: 'naqouz', nameAr: 'ناقوز خليجي', nameEn: 'Gulf Naqouz' },
  { id: 'hajeeni', nameAr: 'هجيني ومسحوب', nameEn: 'Hajeeni' },
  { id: 'badawi', nameAr: 'بداوي حماسي', nameEn: 'Energetic Badawi' },
  { id: 'zaffa_gulf', nameAr: 'زفة ملكية خليجية', nameEn: 'Royal Gulf Zaffa' },
  { id: 'folk', nameAr: 'شيلة شعبية', nameEn: 'Folk Shayla' },
  { id: 'modern', nameAr: 'شيلة حديثة', nameEn: 'Modern Shayla' },
  { id: 'contemporary_beat', nameAr: 'شيلة بإيقاع معاصر', nameEn: 'Contemporary Beat' },
];

export const ARABIC_MAQAMS = [
  { id: 'bayati', nameAr: 'البياتي', nameEn: 'Bayati', descAr: 'الأكثر أصالة للشيلات السعودية والتراث النجدي' },
  { id: 'hijaz', nameAr: 'الحجاز', nameEn: 'Hijaz', descAr: 'طابع مهيب وحماسي قوي بروح شرقية واضحة' },
  { id: 'saba', nameAr: 'الصبا', nameEn: 'Saba', descAr: 'شجن عميق مثالي للرثاء والمشاعر الدافئة' },
  { id: 'rast', nameAr: 'الرست', nameEn: 'Rast', descAr: 'فخم ومتزن يناسب الشيلات الوطنية والترحيبية' },
  { id: 'nahawand', nameAr: 'النهاوند', nameEn: 'Nahawand', descAr: 'عاطفي وعصري مثالي للزفات والتوزيع الحديث' },
  { id: 'kurd', nameAr: 'الكرد', nameEn: 'Kurd', descAr: 'انسيابي دافئ للشيلات العاطفية المعاصرة' },
  { id: 'ajam', nameAr: 'العجم', nameEn: 'Ajam', descAr: 'مشرق واحتفالي لمناسبات التخرج والنجاح' },
];

export const MOODS = [
  { id: 'energetic', nameAr: 'حماسي', nameEn: 'Energetic' },
  { id: 'shaji', nameAr: 'شجي', nameEn: 'Soulful (Shaji)' },
  { id: 'sad', nameAr: 'حزين', nameEn: 'Melancholic' },
  { id: 'luxurious', nameAr: 'فخم', nameEn: 'Luxurious' },
  { id: 'emotional', nameAr: 'عاطفي', nameEn: 'Emotional' },
  { id: 'festive', nameAr: 'احتفالي', nameEn: 'Festive' },
  { id: 'epic', nameAr: 'ملحمي', nameEn: 'Epic' },
  { id: 'calm', nameAr: 'هادئ', nameEn: 'Calm' },
];

export const INSTRUMENTS = [
  { id: 'oud', nameAr: 'العود', nameEn: 'Oud', defaultIntensity: 75, supportedInCurrentEngine: true },
  { id: 'traditional_percussion', nameAr: 'إيقاعات تراثية (دف وطار)', nameEn: 'Traditional Percussion (Daf & Tar)', defaultIntensity: 80, supportedInCurrentEngine: true },
  { id: 'drums', nameAr: 'طبول ودرامز', nameEn: 'Drums', defaultIntensity: 60, supportedInCurrentEngine: true },
  { id: 'strings', nameAr: 'وتريات وأوركسترا', nameEn: 'Strings', defaultIntensity: 55, supportedInCurrentEngine: true },
  { id: 'synthesizers', nameAr: 'مؤثرات وسينث حديث (غير مفعّل في محرك DSP الحالي)', nameEn: 'Synthesizers (Unsupported in Current Engine)', defaultIntensity: 0, supportedInCurrentEngine: false },
  { id: 'bass', nameAr: 'بيس عميق', nameEn: 'Deep Bass', defaultIntensity: 50, supportedInCurrentEngine: true },
  { id: 'claps', nameAr: 'صفقة خليجية', nameEn: 'Gulf Claps', defaultIntensity: 70, supportedInCurrentEngine: true },
  { id: 'gulf_rhythms', nameAr: 'عناصر إيقاعية خليجية', nameEn: 'Gulf Rhythmic Elements', defaultIntensity: 75, supportedInCurrentEngine: true },
];

export const DEFAULT_VOICE_PROFILES: VoiceProfileConfig[] = [
  {
    id: 'male_deep_powerful',
    nameAr: 'صوت رجالي عميق وفخم (نجدي)',
    nameEn: 'Male Deep & Powerful',
    descriptionAr: 'إلقاء شعري بنبرة جهيرة عبر Gemini TTS (Charon) مناسب لشيلات الفخر والترحيب — ليس غناءً لحنياً كاملاً.',
    descriptionEn: 'Deep commanding spoken-poetry voice via Gemini TTS (Charon).',
    gender: 'male',
    voiceCategory: 'speech_voice',
    voiceCategoryLabelAr: 'إلقاء شعري (Speech TTS · Charon)',
    geminiVoiceName: 'Charon',
    toneAr: 'قرار فخم',
    dialectAr: 'نجدي أصيل',
    licensedConsentVerified: false,
    enabled: true,
    licenseType: 'provider_standard_tts',
  },
  {
    id: 'male_warm_emotional',
    nameAr: 'صوت رجالي دافئ وشجي',
    nameEn: 'Male Warm & Emotional',
    descriptionAr: 'إلقاء شعري دافئ عبر Gemini TTS (Orus) للأبيات العاطفية والذكريات.',
    descriptionEn: 'Warm emotional spoken-poetry timbre via Gemini TTS (Orus).',
    gender: 'male',
    voiceCategory: 'speech_voice',
    voiceCategoryLabelAr: 'إلقاء شعري (Speech TTS · Orus)',
    geminiVoiceName: 'Orus',
    toneAr: 'دافئ شجي',
    dialectAr: 'خليجي عام',
    licensedConsentVerified: false,
    enabled: true,
    licenseType: 'provider_standard_tts',
  },
  {
    id: 'male_youthful',
    nameAr: 'صوت شبابي خليجي حديث',
    nameEn: 'Male Youthful',
    descriptionAr: 'إلقاء شبابي صافٍ عبر Gemini TTS (Puck) للزفات والمناسبات العصرية.',
    descriptionEn: 'Bright contemporary spoken-poetry voice via Gemini TTS (Puck).',
    gender: 'male',
    voiceCategory: 'speech_voice',
    voiceCategoryLabelAr: 'إلقاء شعري (Speech TTS · Puck)',
    geminiVoiceName: 'Puck',
    toneAr: 'صافٍ عصري',
    dialectAr: 'سعودي حديث',
    licensedConsentVerified: false,
    enabled: true,
    licenseType: 'provider_standard_tts',
  },
  {
    id: 'male_traditional_gulf',
    nameAr: 'صوت إلقاء تراثي بدوي أصيل',
    nameEn: 'Male Traditional Gulf Style',
    descriptionAr: 'إلقاء شعري إيقاعي رصين عبر Gemini TTS (Algenib) لوضوح الأبيات النبطية.',
    descriptionEn: 'Measured rhythmic Nabati poetic recitation via Gemini TTS (Algenib).',
    gender: 'male',
    voiceCategory: 'rhythmic_spoken_poetry',
    voiceCategoryLabelAr: 'إلقاء شعري إيقاعي (Algenib)',
    geminiVoiceName: 'Algenib',
    toneAr: 'تراثي متزن',
    dialectAr: 'نجدي / سامري',
    licensedConsentVerified: false,
    enabled: true,
    licenseType: 'provider_standard_tts',
  },
  {
    id: 'male_energetic',
    nameAr: 'صوت حماسي للعرضة والخطوة',
    nameEn: 'Male Energetic Performance',
    descriptionAr: 'إلقاء شعري إيقاعي حماسي قوي عبر Gemini TTS (Fenrir) للمناسبات والاحتفالات.',
    descriptionEn: 'High-projection energetic poetic delivery via Gemini TTS (Fenrir).',
    gender: 'male',
    voiceCategory: 'rhythmic_spoken_poetry',
    voiceCategoryLabelAr: 'إلقاء شعري إيقاعي (Fenrir)',
    geminiVoiceName: 'Fenrir',
    toneAr: 'جهوري حماسي',
    dialectAr: 'نجدي / جنوبي',
    licensedConsentVerified: false,
    enabled: true,
    licenseType: 'provider_standard_tts',
  },
  {
    id: 'group_vocals',
    nameAr: 'أصوات جماعية (كورال سعودي)',
    nameEn: 'Group Vocals (Disabled in TTS Mode)',
    descriptionAr: 'غير متاح في المحرك الهجين الحالي — محرك TTS يولّد صوتاً فردياً فقط. يتطلب مزود غناء جماعي حقيقي.',
    descriptionEn: 'Disabled in single-voice TTS hybrid mode; requires a genuine multi-voice singing provider.',
    gender: 'group',
    voiceCategory: 'group_vocal',
    voiceCategoryLabelAr: 'كورال جماعي (غير متاح في وضع TTS)',
    geminiVoiceName: null,
    toneAr: 'يتطلب مزود غناء',
    dialectAr: 'سعودي جماعي',
    licensedConsentVerified: false,
    enabled: false,
    disabledReasonAr: 'غير مدعوم في محرك Gemini TTS الفردي. اختر صوتاً فردياً واستخدم مؤثر Double Tracking / Stereo Doubling.',
    licenseType: 'requires_paid_music_provider',
  },
  {
    id: 'chorus_response',
    nameAr: 'منشد رئيسي + ردود كورال جماعي',
    nameEn: 'Chorus & Response (Disabled in TTS Mode)',
    descriptionAr: 'غير متاح في المحرك الهجين الحالي — لن يتم استبداله سراً بصوت فردي. يتطلب مزود غناء حقيقي.',
    descriptionEn: 'Disabled in single-voice TTS mode; never silently replaced with a solo voice.',
    gender: 'group',
    voiceCategory: 'group_vocal',
    voiceCategoryLabelAr: 'ردود كورال (غير متاح في وضع TTS)',
    geminiVoiceName: null,
    toneAr: 'يتطلب مزود غناء',
    dialectAr: 'خليجي تراثي',
    licensedConsentVerified: false,
    enabled: false,
    disabledReasonAr: 'ردود الكورال الجماعية الحقيقية غير مدعومة في وضع TTS الفردي. يمكنك تفعيل مؤثر Stereo Doubling مع صوت فردي.',
    licenseType: 'requires_paid_music_provider',
  },
];

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  vatRate: 0.15,
  currency: 'SAR',
  freeTrialCredits: 3,
  regenerationCreditCost: 1,
  packages: [
    {
      id: 'single_shayla',
      nameAr: 'إنتاج شيلة واحدة',
      nameEn: 'Single Shayla Master',
      audienceAr: 'للأفراد والإهداءات والمناسبات الخاصة',
      audienceEn: 'For personal gifts and individual occasions',
      priceSar: 149,
      creditsIncluded: 3,
      kind: 'single',
      featuresAr: [
        'توليد 3 معاينات موسيقية مختلفة للمقارنة (أ / ب / ج)',
        'تحميل النسخة النهائية المختارة بجودة WAV 16-bit Stereo',
        'مساعد الكلمات والتشكيل التلقائي بالذكاء الاصطناعي',
        'ترخيص استخدام شخصي ومناسبات عائلية',
      ],
      featuresEn: [
        'Generate 3 distinct musical previews (A / B / C)',
        'Download chosen final master in WAV 16-bit Stereo',
        'AI Arabic poetry & Tashkeel assistant included',
        'Personal & private occasion license',
      ],
    },
    {
      id: 'pro_three_preview',
      nameAr: 'باقة الإنتاج الاحترافي (3 معاينات + ماستر 24-bit)',
      nameEn: 'Pro 3-Preview Studio Package',
      audienceAr: 'للأفراح والزفات والفعاليات الكبرى',
      audienceEn: 'For weddings, Zaffa, and grand ceremonies',
      priceSar: 249,
      creditsIncluded: 6,
      kind: 'bundle',
      highlighted: true,
      featuresAr: [
        '3 معاينات احترافية + 3 محاولات إعادة توليد إضافية',
        'تحميل ماستر استوديو WAV 24-bit (48 kHz) و WAV 16-bit',
        'تحكم متقدم في الصدى والماسترينج وتوازن الآلات',
        'رابط استماع خاص قابل للمشاركة + حفظ دائم في مكتبتك',
      ],
      featuresEn: [
        '3 professional previews + 3 extra regeneration credits',
        'Studio master downloads in WAV 24-bit (48 kHz) & WAV 16-bit',
        'Advanced reverb, echo, and stereo balance controls',
        'Private shareable listening link + permanent library vault',
      ],
    },
    {
      id: 'commercial_license',
      nameAr: 'باقة الترخيص التجاري والإعلامي',
      nameEn: 'Commercial & Broadcast License',
      audienceAr: 'للشركات ومنظمي الفعاليات والمنصات الإعلامية',
      audienceEn: 'For brands, event agencies, and media studios',
      priceSar: 499,
      creditsIncluded: 12,
      kind: 'license',
      featuresAr: [
        'حقوق استخدام تجاري وإعلاني كاملة على جميع المنصات',
        'أولوية في التوليد + جميع جودات الماستر المتاحة',
        'فاتورة ضريبية مفصلة بالريال السعودي (شاملة الرقم المرجعي)',
        'إضافة أولوية لاستوديو الفيديو فور إطلاقه',
      ],
      featuresEn: [
        'Full commercial and broadcast distribution rights',
        'Priority generation queue + all available studio masters',
        'Detailed SAR tax invoice & transaction documentation',
        'Early access priority to upcoming Video Studio',
      ],
    },
    {
      id: 'monthly_creator',
      nameAr: 'اشتراك الشعراء والمنشدين الشهري',
      nameEn: 'Monthly Creator Subscription',
      audienceAr: 'للمنتجين والشعراء ذوي الإنتاج المستمر',
      audienceEn: 'For active poets and frequent producers',
      priceSar: 599,
      creditsIncluded: 30,
      kind: 'subscription',
      featuresAr: [
        '30 رصيد توليد شهرياً (حتى 10 شيلات كاملة بـ 3 معاينات)',
        'حفظ غير محدود للقصائد والمشاريع في المكتبة السحابية',
        'ترقية تلقائية لأعلى جودة ماستر متوفرة',
        'إمكانية الإلغاء أو التعديل في أي وقت',
      ],
      featuresEn: [
        '30 monthly generation credits (up to 10 full Shaylat)',
        'Unlimited cloud poetry & project library storage',
        'Automatic highest-resolution studio master access',
        'Cancel or modify subscription anytime',
      ],
    },
  ],
  promoCodes: [
    {
      code: 'SAUDI15',
      discountPercent: 15,
      active: true,
      descriptionAr: 'خصم ترحيبي 15% على باقات الإنتاج',
    },
    {
      code: 'SHEELATI20',
      discountPercent: 20,
      active: true,
      descriptionAr: 'خصم خاص 20% لإطلاق المنصة',
    },
  ],
};

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  maintenanceMode: false,
  maxLyricsChars: 8000,
  maxDailyGenerationsPerUser: 20,
  musicProviderMode: 'demo',
  externalMusicProviderEnabled: false,
  geminiAssistantEnabled: true,
  videoModuleEnabled: false,
  demoCheckoutEnabled: true,
};

export const TESTIMONIALS = [
  {
    nameAr: 'الشاعر فهد بن عبدالله القحطاني',
    roleAr: 'شاعر نبطي · الرياض',
    quoteAr:
      'كتبت قصيدة لزواج أخي، وخلال دقائق استمعت إلى 3 توزيعات مختلفة بين النجدي الأصيل والخليجي الحديث. ميزة مقارنة النسخ قبل الشراء منحتني ثقة كاملة في النتيجة.',
    metricAr: '3 معاينات مقارنة خلال 4 دقائق',
  },
  {
    nameAr: 'سارة المنصور',
    roleAr: 'مديرة تنظيم فعاليات · جدة',
    quoteAr:
      'مساعد الكلمات والتشكيل التلقائي حافظ على أبيات العميل حرفياً مع ضبط الوزن، والفاتورة التفصيلية بالريال السعودي سهلت إجراءاتنا المحاسبية.',
    metricAr: '12 شيلة مناسبات خاصة',
  },
  {
    nameAr: 'خالد بن ناصر العتيبي',
    roleAr: 'منتج محتوى تراثي · الدمام',
    quoteAr:
      'التحكم الدقيق في المقامات مثل البياتي والحجاز مع ضبط سرعة الإيقاع والعود والصفقة جعل الواجهة أقرب لاستوديو صوتي حقيقي منها لمجرد أداة تقليدية.',
    metricAr: 'جودة WAV 24-bit استوديو',
  },
];

export const FAQ_ITEMS = [
  {
    qAr: 'كيف تعمل ميزة المعاينات الثلاث قبل الدفع؟',
    aAr: 'بعد إدخال كلماتك واختيار المقام والأسلوب الصوتي، يولّد النظام 3 توزيعات موسيقية متميزة لنفس القصيدة (أ: تراثية، ب: خليجية حديثة، ج: حماسية). تستمع إليها وتقارن بينها بحرية، ولا تدفع إلا عند اختيارك النسخة التي ترضيك لتحميل الماستر النهائي.',
  },
  {
    qAr: 'هل يتم تعديل كلماتي الأصلية تلقائياً؟',
    aAr: 'لا إطلاقاً. نحترم ملكية الشاعر ونصه الأصلي. عند استخدام زر "ساعدني في تحسين الكلمات" يعرض لك النظام الاقتراحات والتشكيل جنباً إلى جنب، ولا يُستبدل النص الأصلي إلا بموافقتك الصريحة.',
  },
  {
    qAr: 'هل تقلّد المنصة أصوات منشدين حقيقيين؟',
    aAr: 'لا. تلتزم شيلتي AI بصرامة بحقوق الأصوات والملكية الفكرية؛ جميع البصمات الصوتية المتوفرة هي نماذج صوتية أصلية مرخصة، ولا نسمح بتقليد أي منشد أو شخصية عامة دون تفويض خطي موثق.',
  },
  {
    qAr: 'ما هو وضع التجربة (DEMO MODE) الظاهر في الإصدار الأول؟',
    aAr: 'يعمل مساعد الكلمات والتشكيل والتوجيه الموسيقي فعلياً عبر Google Gemini AI وقاعدة بيانات Firebase. أما محرك التوليد الصوتي وبوابة الدفع فيعملان في وضع تجريبي شفاف (DEMO) بمحرك توليف مقامات خليجية حقيقي قابل للاستماع، ومصممان معمارياً للربط المباشر مع مزودي الموسيقى وبوابات الدفع السعودية (ميسر، هايبر باي، باي تابس).',
  },
  {
    qAr: 'ما هي صيغ التحميل المتوفرة بعد إتمام الدفع؟',
    aAr: 'نوفر حالياً التحميل المباشر للماستر النهائي بصيغ WAV 16-bit (44.1 kHz) و WAV 24-bit (48 kHz) عبر روابط موقعة مؤقتة وآمنة، مع جاهزية كاملة لإضافة MP3 320kbps و FLAC و AAC عند ربط محول الصوت الخارجي (FFmpeg).',
  },
];
