import { StudioType } from '../providers/adapters/types';

export type VoiceCategory =
  | 'speech_voice'
  | 'rhythmic_spoken_poetry'
  | 'singing_voice'
  | 'group_vocal';

export type VoiceGender = 'male' | 'female' | 'ensemble';
export type VoiceAgeGroup = 'youthful' | 'mature' | 'all_ages';
export type VoicePerformanceTag =
  | 'najdi'
  | 'hijazi'
  | 'janoubi'
  | 'khaleeji'
  | 'tarab'
  | 'inshadi'
  | 'energetic'
  | 'romantic_calm'
  | 'zaffa';

export type VoiceLicensingStatus =
  | 'original_licensed_synthetic_voice'
  | 'provider_standard_tts_unverified_custom_license'
  | 'requires_paid_music_provider';

export interface StandardizedVoiceProfile {
  voiceId: string;
  legacyAliases?: string[];
  displayNameAr: string;
  displayNameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  gender: VoiceGender;
  ageGroup: VoiceAgeGroup;
  ageGroupLabelAr: string;
  performanceTags: VoicePerformanceTag[];
  suitableStudios: StudioType[];
  voiceCategory: VoiceCategory;
  voiceCategoryLabelAr: string;
  voiceCategoryLabelEn: string;
  supportedDialects: string[];
  vocalRange:
    | 'baritone_deep'
    | 'tenor_warm'
    | 'tenor_bright'
    | 'baritone_epic'
    | 'alto_warm'
    | 'soprano_velvet'
    | 'soprano_festive'
    | 'ensemble_choir';
  vocalRangeLabelAr: string;
  vocalRangeLabelEn: string;
  supportedProviders: string[];
  preservesIdentityAcrossSections: boolean;
  isRealArtistImpersonation: false;
  sampleAudioUrl: string;
  sampleLineAr: string;
  licensingStatus: VoiceLicensingStatus;
  licensingNoteAr: string;
  licensingNoteEn: string;
  availabilityStatus: 'active' | 'beta' | 'disabled';
  disabledReasonAr?: string;
  disabledReasonEn?: string;
  providerVoiceMapping: {
    sheelati_hybrid_vocal_dsp: {
      geminiVoiceName: string | null;
      deliveryMode: 'poetic_recitation_tts' | 'unsupported_in_single_voice_tts';
      stylePromptEn: string;
    };
    google_lyria_4: { promptDescriptorEn: string; controlMode: 'prompt_plus_session_consistency' };
    google_lyria_3: { promptDescriptorEn: string; controlMode: 'prompt_approximated' };
    elevenlabs_music: { promptDescriptorEn: string; controlMode: 'prompt_approximated' };
  };
}

/**
 * Authoritative Original Licensed Singing & Vocal Library for SHEELATI AI.
 *
 * Guarantees:
 * 1. Preserves all 7 existing legacy voice IDs for full backwards compatibility with saved projects.
 * 2. Adds original Male & Female singing voices across Najdi, Hijazi, Janoubi, Khaleeji, Tarab,
 *    Inshadi, Energetic, Calm/Romantic, and Zaffat categories.
 * 3. ZERO impersonation of real artists (`isRealArtistImpersonation: false` strictly enforced).
 * 4. Strictly separates true singing profiles (`singing_voice`, requires Lyria 4 / Lyria 3.5 / ElevenLabs)
 *    from legacy TTS speech voices (`speech_voice` / `rhythmic_spoken_poetry`).
 */
export const STANDARDIZED_VOICE_PROFILES: StandardizedVoiceProfile[] = [
  // ================= EXISTING PRESERVED PROFILES (Backwards Compatible) =================
  {
    voiceId: 'male_deep_powerful',
    legacyAliases: ['deep'],
    displayNameAr: 'فهد النجدي — صوت رجالي عميق وفخم',
    displayNameEn: 'Fahad Al-Najdi — Deep Commanding Male',
    descriptionAr: 'نبرة نجدية جهيرة ووقورة مثالية لشيلات الفخر والمدح والزفات الرجالية الفخمة.',
    descriptionEn: 'Deep commanding Najdi baritone ideal for pride Shaylat and ceremonial male Zaffat.',
    gender: 'male',
    ageGroup: 'mature',
    ageGroupLabelAr: 'صوت ناضج',
    performanceTags: ['najdi', 'inshadi', 'energetic', 'zaffa'],
    suitableStudios: ['shayla', 'song', 'zaffa'],
    voiceCategory: 'speech_voice',
    voiceCategoryLabelAr: 'يدعم الغناء الحقيقي (Lyria 4) + معاينة إلقاء TTS',
    voiceCategoryLabelEn: 'True Singing (Lyria 4) + TTS Preview',
    supportedDialects: ['najdi', 'saudi_general', 'khaleeji'],
    vocalRange: 'baritone_deep',
    vocalRangeLabelAr: 'طبقة جهيرة عميقة (Baritone)',
    vocalRangeLabelEn: 'Deep Baritone',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music', 'sheelati_hybrid_vocal_dsp'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'يا دارنا اللي للمكارم منارة، في ظل عزك نرتقي للمعالي',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr:
      'بصمة صوتية أصلية غير منسوبة لأي فنان حقيقي؛ في وضع Lyria 4 يؤدي غناءً لحنياً كاملاً وفي الوضع الهجين إلقاءً تجريبياً فقط.',
    licensingNoteEn:
      'Original synthetic persona with zero real-artist impersonation; performs full melodic singing on Lyria 4 and spoken recitation only in hybrid preview.',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: 'Charon',
        deliveryMode: 'poetic_recitation_tts',
        stylePromptEn:
          'Deep, commanding, resonant Saudi male narrator performing Arabic Nabati poetry with majestic pride and clear Gulf diction',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Mature, deep, commanding Saudi Najdi male baritone singer with rich chest resonance, authentic Gulf Shayla melodic phrasing, natural breathing, and noble heroic vocal presence (original voice, no celebrity imitation)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'deep commanding Saudi male baritone Shayla vocalist with noble Najdi resonance',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'deep authoritative Gulf Arabic male vocalist, traditional Shayla timbre',
        controlMode: 'prompt_approximated',
      },
    },
  },
  {
    voiceId: 'male_warm_emotional',
    legacyAliases: ['warm'],
    displayNameAr: 'طارق الحجازي — صوت دافئ وشجي',
    displayNameEn: 'Tariq Al-Hijazi — Warm Emotional Male',
    descriptionAr: 'نبرة شجية دافئة غنية بالإحساس والعُرَب الصوتية للأغاني العاطفية والشيلات الهادئة.',
    descriptionEn: 'Warm expressive Arabic tenor with soulful ornamentation for emotional songs and Shaji Shaylat.',
    gender: 'male',
    ageGroup: 'mature',
    ageGroupLabelAr: 'صوت ناضج',
    performanceTags: ['hijazi', 'khaleeji', 'tarab', 'romantic_calm'],
    suitableStudios: ['shayla', 'song', 'zaffa'],
    voiceCategory: 'speech_voice',
    voiceCategoryLabelAr: 'يدعم الغناء الحقيقي (Lyria 4) + معاينة إلقاء TTS',
    voiceCategoryLabelEn: 'True Singing (Lyria 4) + TTS Preview',
    supportedDialects: ['najdi', 'hijazi', 'khaleeji', 'samri'],
    vocalRange: 'tenor_warm',
    vocalRangeLabelAr: 'طبقة دافئة شجية (Warm Tenor)',
    vocalRangeLabelEn: 'Warm Emotional Tenor',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music', 'sheelati_hybrid_vocal_dsp'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'سرى بي الشوق مع هبة نسيم، وذكرى غاليٍ ما غاب طيفه',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr:
      'بصمة صوتية أصلية مرخّصة بدون تقليد أي فنان؛ تؤدي الغناء الحقيقي على Lyria 4.',
    licensingNoteEn:
      'Original licensed synthetic vocal persona without real-artist impersonation.',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: 'Orus',
        deliveryMode: 'poetic_recitation_tts',
        stylePromptEn:
          'Warm, soulful, emotional Gulf Arabic male narrator performing Shayla poetry with tender breathy phrasing',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Warm, deeply emotional Hijazi/Gulf male tenor singer with velvety timbre, delicate Arabic melisma (Arab), tender breathy phrasing, and authentic Shaji pathos (original voice)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'warm emotional Saudi male tenor vocalist with expressive Arabic vibrato and Shaji phrasing',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'soulful emotional Gulf male singer with gentle poetic vibrato',
        controlMode: 'prompt_approximated',
      },
    },
  },
  {
    voiceId: 'male_youthful',
    displayNameAr: 'راكان الخليجي — صوت شبابي حديث',
    displayNameEn: 'Rakan Al-Khaleeji — Youthful Modern Gulf Male',
    descriptionAr: 'صوت شبابي مشرق وصافٍ للأغاني الخليجية الحديثة وزفات العرسان والشيلات العصرية.',
    descriptionEn: 'Bright youthful modern Khaleeji tenor for contemporary pop songs, Zaffat, and modern Shaylat.',
    gender: 'male',
    ageGroup: 'youthful',
    ageGroupLabelAr: 'صوت شاب',
    performanceTags: ['khaleeji', 'romantic_calm', 'zaffa'],
    suitableStudios: ['shayla', 'song', 'zaffa'],
    voiceCategory: 'speech_voice',
    voiceCategoryLabelAr: 'يدعم الغناء الحقيقي (Lyria 4) + معاينة إلقاء TTS',
    voiceCategoryLabelEn: 'True Singing (Lyria 4) + TTS Preview',
    supportedDialects: ['khaleeji', 'hijazi', 'najdi', 'modern_arabic'],
    vocalRange: 'tenor_bright',
    vocalRangeLabelAr: 'طبقة شبابية مشرقة (Bright Tenor)',
    vocalRangeLabelEn: 'Bright Modern Tenor',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music', 'sheelati_hybrid_vocal_dsp'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'أقبلت كالبدر في ليلة سرور، والورد يفرش خطوتك بالعطور',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr:
      'صوت شبابي خليجي أصلي غير مقلِّد لأي فنان حقيقي.',
    licensingNoteEn:
      'Original youthful Gulf vocal persona without real-artist impersonation.',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: 'Puck',
        deliveryMode: 'poetic_recitation_tts',
        stylePromptEn:
          'Bright, clear, youthful Saudi male poetic narrator with crisp articulation and uplifting contemporary Gulf rhythm',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Youthful, bright, charismatic modern Khaleeji male pop tenor singer with clean contemporary studio articulation, warm romantic smile in the voice, and agile Gulf runs (original voice)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'youthful clear modern Gulf male vocalist with bright celebratory tone',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'clean youthful Khaleeji male pop vocalist',
        controlMode: 'prompt_approximated',
      },
    },
  },
  {
    voiceId: 'male_traditional_gulf',
    legacyAliases: ['traditional', 'male_poetic_traditional'],
    displayNameAr: 'سعد البادي — صوت تراثي وإنشادي أصيل',
    displayNameEn: 'Saad Al-Badi — Traditional Heritage Male',
    descriptionAr: 'أداء إنشادي وتراثي رصين بنَفَس صحراوي أصيل للشيلات التراثية والهجيني والسامري.',
    descriptionEn: 'Authentic heritage Bedouin & Inshadi male voice tailored for Nabati poetry and Samri.',
    gender: 'male',
    ageGroup: 'mature',
    ageGroupLabelAr: 'صوت ناضج',
    performanceTags: ['najdi', 'inshadi', 'khaleeji'],
    suitableStudios: ['shayla', 'zaffa'],
    voiceCategory: 'rhythmic_spoken_poetry',
    voiceCategoryLabelAr: 'يدعم الغناء الإنشادي (Lyria 4) + معاينة إلقاء',
    voiceCategoryLabelEn: 'Inshadi Singing (Lyria 4) + Recitation Preview',
    supportedDialects: ['najdi', 'bedouin_nabati', 'samri', 'khaleeji'],
    vocalRange: 'baritone_deep',
    vocalRangeLabelAr: 'طبقة تراثية إنشادية رصينة',
    vocalRangeLabelEn: 'Traditional Inshadi Baritone',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music', 'sheelati_hybrid_vocal_dsp'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'يا مرحبا ترحيبةٍ ترفع الراس، في ليلةٍ يزدان فيها حضورك',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr: 'صوت إنشادي تراثي أصلي مرخّص لا يقلّد أي منشد حقيقي.',
    licensingNoteEn: 'Original synthetic heritage voice with zero impersonation.',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: 'Algenib',
        deliveryMode: 'poetic_recitation_tts',
        stylePromptEn:
          'Authentic traditional Najdi Bedouin male poetic reciter delivering Saudi Nabati verses with measured rhythmic poise',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Authentic traditional Saudi Bedouin male Inshadi & Shayla vocalist with resonant desert projection, crisp Nabati consonants, and traditional melodic sustains (original voice)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'authentic traditional Saudi Bedouin male Shayla singer with crisp desert intonation',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'traditional Bedouin Gulf male Shayla singer with clear classical diction',
        controlMode: 'prompt_approximated',
      },
    },
  },
  {
    voiceId: 'male_energetic',
    legacyAliases: ['energetic', 'male_epic_ceremonial'],
    displayNameAr: 'بندر الجنوبي — صوت حماسي للعرضة والخطوة',
    displayNameEn: 'Bandar Al-Janoubi — Heroic Energetic Male',
    descriptionAr: 'صوت حماسي مرتفع البروز والقوة مناسب لشيلات العرضة والخطوة الجنوبية والأغاني الحماسية.',
    descriptionEn: 'High-energy heroic male voice built for Ardah, Southern Khatwah, and anthemic productions.',
    gender: 'male',
    ageGroup: 'youthful',
    ageGroupLabelAr: 'صوت شاب حماسي',
    performanceTags: ['janoubi', 'najdi', 'energetic'],
    suitableStudios: ['shayla', 'song', 'zaffa'],
    voiceCategory: 'rhythmic_spoken_poetry',
    voiceCategoryLabelAr: 'يدعم الغناء الحماسي (Lyria 4) + معاينة إلقاء',
    voiceCategoryLabelEn: 'Energetic Singing (Lyria 4) + Recitation Preview',
    supportedDialects: ['janoubi', 'najdi', 'ardah', 'khaleeji'],
    vocalRange: 'baritone_epic',
    vocalRangeLabelAr: 'طبقة حماسية عالية البروز',
    vocalRangeLabelEn: 'High-Projection Heroic Baritone',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music', 'sheelati_hybrid_vocal_dsp'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'حنا هل الطولات والعزم الأكيد، يوم الملاقى ما نهاب الصعايب',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr: 'صوت حماسي أصلي مرخّص بدون تقليد أي فنان.',
    licensingNoteEn: 'Original energetic vocal persona without artist impersonation.',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: 'Fenrir',
        deliveryMode: 'poetic_recitation_tts',
        stylePromptEn:
          'Bold, energetic, high-projection Saudi Ardah & Southern Khatwah male performer with spirited rhythmic cadence',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Powerful, fiery, high-energy Saudi Southern (Janoubi) and Ardah male vocalist with commanding celebratory projection, bold chest belt, and driving rhythmic attack (original voice)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'powerful energetic Saudi Ardah male chanter with strong celebratory projection',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'energetic triumphant Saudi male vocalist for Ardah rhythm',
        controlMode: 'prompt_approximated',
      },
    },
  },

  // ================= NEW ORIGINAL SINGING LIBRARY (TARAB, HIJAZI, JANOUBI & FEMALE VOICES) =================
  {
    voiceId: 'male_tarab_master',
    displayNameAr: 'سلطان الطربي — صوت طربي خليجي ناضج',
    displayNameEn: 'Sultan Al-Tarabi — Mature Gulf Tarab Singer',
    descriptionAr: 'صوت غنائي طربي عميق متقن للعُرَب والمواويل والأغاني الخليجية والطربية الكلاسيكية.',
    descriptionEn: 'Rich mature Arabic Tarab vocalist excelling in classical Maqam ornamentation and emotional ballads.',
    gender: 'male',
    ageGroup: 'mature',
    ageGroupLabelAr: 'صوت ناضج طربي',
    performanceTags: ['tarab', 'khaleeji', 'hijazi', 'romantic_calm'],
    suitableStudios: ['song', 'zaffa', 'shayla'],
    voiceCategory: 'singing_voice',
    voiceCategoryLabelAr: 'صوت غنائي حقيقي (يتطلب Lyria 4 / مزود غناء)',
    voiceCategoryLabelEn: 'True Singing Voice (Requires Full Song Provider)',
    supportedDialects: ['khaleeji', 'hijazi', 'najdi', 'modern_arabic'],
    vocalRange: 'tenor_warm',
    vocalRangeLabelAr: 'طبقة طربية مرنة (Tarab Tenor)',
    vocalRangeLabelEn: 'Expressive Tarab Tenor',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'يا ليل السهر خذني على لحن العود، وداوِ جروح الشوق بنغمة طرب',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr:
      'صوت غنائي طربي أصلي مخصص لمحركات الغناء الحقيقي (Lyria 4) ولا يُستبدل أبداً بإلقاء TTS.',
    licensingNoteEn:
      'Original Tarab singing persona strictly for Full Song Generation providers (never substituted with TTS).',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: null,
        deliveryMode: 'unsupported_in_single_voice_tts',
        stylePromptEn: '',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Seasoned, soulful Gulf Arabic Tarab male singer with velvety mature tone, intricate quarter-tone Arabic melisma (Arab), lush vibrato, and dramatic Maqam dynamics (original synthetic voice)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'mature Gulf Arabic Tarab male singer with rich classical vibrato and emotional phrasing',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'mature Arabic Tarab male vocalist with classical warmth',
        controlMode: 'prompt_approximated',
      },
    },
  },
  {
    voiceId: 'male_hijazi_melodic',
    displayNameAr: 'عمر الحجازي — صوت حجازي طربي وزفات',
    displayNameEn: 'Omar Al-Hijazi — Hijazi Melodic & Zaffa Singer',
    descriptionAr: 'صوت حجازي عذب بطابع المجسّات والزفات الحجازية والأغاني الرومانسية الراقية.',
    descriptionEn: 'Melodic Western Saudi Hijazi voice ideal for Hijazi Zaffat, Majassat flourishes, and warm songs.',
    gender: 'male',
    ageGroup: 'youthful',
    ageGroupLabelAr: 'صوت شاب عذب',
    performanceTags: ['hijazi', 'tarab', 'zaffa', 'romantic_calm'],
    suitableStudios: ['zaffa', 'song', 'shayla'],
    voiceCategory: 'singing_voice',
    voiceCategoryLabelAr: 'صوت غنائي حقيقي (يتطلب Lyria 4 / مزود غناء)',
    voiceCategoryLabelEn: 'True Singing Voice (Requires Full Song Provider)',
    supportedDialects: ['hijazi', 'khaleeji', 'modern_arabic'],
    vocalRange: 'tenor_bright',
    vocalRangeLabelAr: 'طبقة حجازية عذبة',
    vocalRangeLabelEn: 'Melodic Hijazi Tenor',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'يا زين طلتك في ليلة الفرح والسرور، والعود يعزف لحن الهنا والوفا',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr: 'صوت حجازي أصلي مرخّص لمحركات الغناء الحقيقي دون تقليد أي فنان.',
    licensingNoteEn: 'Original licensed Hijazi singing voice without artist impersonation.',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: null,
        deliveryMode: 'unsupported_in_single_voice_tts',
        stylePromptEn: '',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Sweet, melodic Western Saudi Hijazi male tenor singer with authentic Hijazi Majassat vocal ornaments, joyful celebratory warmth, and clean studio clarity (original voice)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'melodic Saudi Hijazi male singer for celebratory Zaffat and romantic Arabic songs',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'warm melodic Arabic male singer with celebratory tone',
        controlMode: 'prompt_approximated',
      },
    },
  },
  {
    voiceId: 'female_zaffa_royal',
    displayNameAr: 'نورة الملكية — صوت نسائي فاخر للزفات',
    displayNameEn: 'Noura Al-Malakiyah — Royal Female Zaffa Vocalist',
    descriptionAr: 'صوت نسائي خليجي ناعم وفخم مخصص لزفات دخول العروس وزفات الملكة والأفراح النسائية.',
    descriptionEn: 'Regal, luminous Gulf female singing voice crafted for bridal entrance Zaffat and wedding celebrations.',
    gender: 'female',
    ageGroup: 'youthful',
    ageGroupLabelAr: 'صوت نسائي شاب فاخر',
    performanceTags: ['zaffa', 'khaleeji', 'najdi', 'romantic_calm'],
    suitableStudios: ['zaffa', 'song'],
    voiceCategory: 'singing_voice',
    voiceCategoryLabelAr: 'صوت غنائي نسائي حقيقي (للزفات والأغاني)',
    voiceCategoryLabelEn: 'True Female Singing Voice (Zaffat & Songs)',
    supportedDialects: ['khaleeji', 'najdi', 'hijazi', 'modern_arabic'],
    vocalRange: 'soprano_festive',
    vocalRangeLabelAr: 'سوبرانو خليجي ملكي (Royal Soprano)',
    vocalRangeLabelEn: 'Royal Gulf Soprano',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'أقبلي يا بدر الليالي وزين الحضور، خطوتك عطرٍ ينثر الفرح والسرور',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr:
      'صوت نسائي أصلي مرخّص يُتاح تلقائياً في استوديو الزفات والأغاني؛ يعمل عبر محركات الغناء الحقيقي فقط.',
    licensingNoteEn:
      'Original licensed female synthetic voice available in Zaffat & Songs studios via Full Song providers.',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: null,
        deliveryMode: 'unsupported_in_single_voice_tts',
        stylePromptEn: '',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Luminous, regal, velvety Gulf Arabic female soprano vocalist singing a luxury Saudi bridal entrance Zaffa with graceful Arabic ornaments, warm breath control, and joyous ceremonial elegance (original voice)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'elegant Gulf Arabic female vocalist singing a royal wedding Zaffa',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'graceful warm Arabic female soprano singer, ceremonial wedding style',
        controlMode: 'prompt_approximated',
      },
    },
  },
  {
    voiceId: 'female_tarab_velvet',
    displayNameAr: 'ليان الطربية — صوت نسائي طربي ورومانسي',
    displayNameEn: 'Layan Al-Tarabiyah — Velvet Female Tarab & Romantic',
    descriptionAr: 'صوت نسائي دافئ ومخملي للأغاني الرومانسية والطربية والعربية الحديثة والهادئة.',
    descriptionEn: 'Velvety, deeply expressive Arabic female alto/soprano for romantic, Tarab, and modern Arab ballads.',
    gender: 'female',
    ageGroup: 'mature',
    ageGroupLabelAr: 'صوت نسائي ناضج ومخملي',
    performanceTags: ['tarab', 'romantic_calm', 'khaleeji', 'hijazi'],
    suitableStudios: ['song', 'zaffa'],
    voiceCategory: 'singing_voice',
    voiceCategoryLabelAr: 'صوت غنائي نسائي حقيقي (للأغاني والزفات)',
    voiceCategoryLabelEn: 'True Female Singing Voice (Songs & Zaffat)',
    supportedDialects: ['khaleeji', 'hijazi', 'modern_arabic'],
    vocalRange: 'alto_warm',
    vocalRangeLabelAr: 'ألتو مخملي دافئ (Velvet Alto)',
    vocalRangeLabelEn: 'Velvet Expressive Alto',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'على وتر الشوق غنّيت اسمك بهمس، وذابت ليالي البعد في دفء لقياك',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr: 'صوت نسائي طربي أصلي مرخّص دون أي تقليد لفنانة حقيقية.',
    licensingNoteEn: 'Original licensed female Tarab persona with zero celebrity imitation.',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: null,
        deliveryMode: 'unsupported_in_single_voice_tts',
        stylePromptEn: '',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Rich, velvety, emotionally intimate Arabic female alto singer blending modern Khaleeji warmth with classic Tarab ornamentation, delicate breath dynamics, and heartfelt resonance (original voice)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'warm velvety Arabic female singer for romantic and Tarab songs',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'velvety emotional Arabic female alto vocalist',
        controlMode: 'prompt_approximated',
      },
    },
  },
  {
    voiceId: 'female_modern_khaleeji',
    displayNameAr: 'دانة الخليج — صوت نسائي شاب عصري',
    displayNameEn: 'Dana Al-Khaleej — Youthful Modern Gulf Female',
    descriptionAr: 'صوت نسائي خليجي شبابي عذب للأغاني الخليجية الحديثة وزفات الخطوبة والملكة.',
    descriptionEn: 'Fresh youthful Khaleeji female voice for modern Gulf pop and engagement Zaffat.',
    gender: 'female',
    ageGroup: 'youthful',
    ageGroupLabelAr: 'صوت نسائي شاب',
    performanceTags: ['khaleeji', 'zaffa', 'romantic_calm'],
    suitableStudios: ['song', 'zaffa'],
    voiceCategory: 'singing_voice',
    voiceCategoryLabelAr: 'صوت غنائي نسائي حقيقي (للأغاني والزفات)',
    voiceCategoryLabelEn: 'True Female Singing Voice (Songs & Zaffat)',
    supportedDialects: ['khaleeji', 'najdi', 'modern_arabic'],
    vocalRange: 'soprano_velvet',
    vocalRangeLabelAr: 'سوبرانو شبابي عذب',
    vocalRangeLabelEn: 'Youthful Velvet Soprano',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'يا فرحة العمر اللي نورت كل الدروب، الليلة عيد والقلب يغني لك شوق',
    licensingStatus: 'original_licensed_synthetic_voice',
    licensingNoteAr: 'صوت نسائي شبابي أصلي مرخّص بدون تقليد أي فنانة.',
    licensingNoteEn: 'Original youthful female synthetic persona without celebrity imitation.',
    availabilityStatus: 'active',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: null,
        deliveryMode: 'unsupported_in_single_voice_tts',
        stylePromptEn: '',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Fresh, crystalline, youthful Khaleeji Arabic female pop singer with effortless studio clarity, joyful modern Gulf phrasing, and warm acoustic intimacy (original voice)',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'youthful clear modern Khaleeji female pop vocalist',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'clear youthful Gulf female pop singer',
        controlMode: 'prompt_approximated',
      },
    },
  },

  // ================= ENSEMBLE / GROUP CHOIR PROFILES (TRUE SINGING PROVIDERS ONLY) =================
  {
    voiceId: 'group_vocals',
    legacyAliases: ['group_saudi_chorus'],
    displayNameAr: 'أصوات جماعية (كورال سعودي موحّد)',
    displayNameEn: 'Saudi Male Group Vocals (Unison Choir)',
    descriptionAr:
      'كورال سعودي جماعي موحّد للعرضة والوطنية والمدح — يعمل حصراً عبر محركات الغناء الحقيقي (Lyria 4) ومعطّل في وضع TTS الفردي.',
    descriptionEn:
      'Unified Saudi male choir for Ardah & patriotic Shaylat — supported strictly on Full Song Generation providers (disabled in single-voice TTS).',
    gender: 'ensemble',
    ageGroup: 'all_ages',
    ageGroupLabelAr: 'مجموعة إنشادية',
    performanceTags: ['najdi', 'janoubi', 'energetic', 'inshadi'],
    suitableStudios: ['shayla', 'zaffa'],
    voiceCategory: 'group_vocal',
    voiceCategoryLabelAr: 'كورال جماعي (يتطلب Lyria 4 / مزود غناء حقيقي)',
    voiceCategoryLabelEn: 'Group Choir (Requires True Singing Provider)',
    supportedDialects: ['najdi', 'ardah', 'janoubi', 'khaleeji'],
    vocalRange: 'ensemble_choir',
    vocalRangeLabelAr: 'مجموعة إنشادية موحّدة',
    vocalRangeLabelEn: 'Multi-Voice Unison Ensemble',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'دام عزك يا وطن فوق السحاب، والمجد يكتب في سمانا قصيدة',
    licensingStatus: 'requires_paid_music_provider',
    licensingNoteAr:
      'يعمل عبر محركات الغناء الحقيقي فقط؛ معطّل في وضع TTS الهجين ولن يتم استبداله سراً بصوت فردي.',
    licensingNoteEn:
      'Requires a true multi-voice AI singing provider; strictly disabled in hybrid TTS mode.',
    availabilityStatus: 'active',
    disabledReasonAr:
      'الأداء الجماعي الحقيقي (Group Choir) غير مدعوم في محرك Gemini TTS الفردي. يعمل عند تفعيل Google Lyria 4.',
    disabledReasonEn:
      'Genuine group choir is unsupported in single-voice TTS mode; requires Google Lyria 4.',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: null,
        deliveryMode: 'unsupported_in_single_voice_tts',
        stylePromptEn: '',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Unified, thunderous Saudi male Ardah and Shayla group choir singing in proud rhythmic unison with authentic collective Gulf resonance',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'unified Saudi male group Shayla choir singing in proud unison',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'unified Gulf Arabic male group choir singing traditional Shayla',
        controlMode: 'prompt_approximated',
      },
    },
  },
  {
    voiceId: 'chorus_response',
    displayNameAr: 'منشد رئيسي + ردود كورال جماعي (ردّات)',
    displayNameEn: 'Lead Vocalist + Group Chorus Response (Raddat)',
    descriptionAr:
      'أداء منشد رئيسي تتبعه ردّات كورال خليجية حقيقية في اللازمة — يعمل حصراً عبر محركات الغناء الحقيقي (Lyria 4).',
    descriptionEn:
      'Lead Shayla vocalist answered by authentic Gulf male chorus responses — strictly via Full Song Generation providers.',
    gender: 'ensemble',
    ageGroup: 'all_ages',
    ageGroupLabelAr: 'منشد + ردود جماعية',
    performanceTags: ['najdi', 'janoubi', 'khaleeji', 'energetic', 'inshadi'],
    suitableStudios: ['shayla', 'zaffa'],
    voiceCategory: 'group_vocal',
    voiceCategoryLabelAr: 'منشد + ردّات كورال (يتطلب Lyria 4)',
    voiceCategoryLabelEn: 'Lead + Group Response (Requires Lyria 4)',
    supportedDialects: ['najdi', 'ardah', 'janoubi', 'khaleeji'],
    vocalRange: 'ensemble_choir',
    vocalRangeLabelAr: 'منشد + ردّات جماعية',
    vocalRangeLabelEn: 'Lead + Group Response Ensemble',
    supportedProviders: ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music'],
    preservesIdentityAcrossSections: true,
    isRealArtistImpersonation: false,
    sampleAudioUrl: '/api/audio/voice-sample',
    sampleLineAr: 'حيّ الله اللي شرفونا بالحضور، يا مرحبا والعود فاح بعطره',
    licensingStatus: 'requires_paid_music_provider',
    licensingNoteAr:
      'يعمل عبر محركات الغناء الحقيقي فقط؛ معطّل في وضع TTS الهجين.',
    licensingNoteEn:
      'Requires a true AI singing provider; strictly disabled in hybrid TTS mode.',
    availabilityStatus: 'active',
    disabledReasonAr:
      'ردود الكورال الجماعية الحقيقية غير مدعومة في محرك Gemini TTS الفردي. تعمل عند تفعيل Google Lyria 4.',
    disabledReasonEn:
      'Call-and-response group chorus requires Google Lyria 4 and is disabled in single-voice TTS.',
    providerVoiceMapping: {
      sheelati_hybrid_vocal_dsp: {
        geminiVoiceName: null,
        deliveryMode: 'unsupported_in_single_voice_tts',
        stylePromptEn: '',
      },
      google_lyria_4: {
        promptDescriptorEn:
          'Expressive Saudi male lead Shayla singer trading call-and-response lines (Raddat) with a powerful unified Gulf male group chorus on every refrain',
        controlMode: 'prompt_plus_session_consistency',
      },
      google_lyria_3: {
        promptDescriptorEn: 'Saudi male lead Shayla singer backed by powerful unison male group chorus responses',
        controlMode: 'prompt_approximated',
      },
      elevenlabs_music: {
        promptDescriptorEn: 'Gulf Arabic male lead singer with energetic male group backing choir',
        controlMode: 'prompt_approximated',
      },
    },
  },
];

export function findVoiceProfile(voiceId?: string): StandardizedVoiceProfile | null {
  if (!voiceId) return null;
  const normalized = voiceId.trim();
  return (
    STANDARDIZED_VOICE_PROFILES.find(
      (v) => v.voiceId === normalized || (v.legacyAliases && v.legacyAliases.includes(normalized))
    ) || null
  );
}

export function listVoicesForStudio(options?: {
  studioType?: StudioType;
  gender?: VoiceGender;
  providerId?: string;
}): StandardizedVoiceProfile[] {
  return STANDARDIZED_VOICE_PROFILES.filter((v) => {
    if (options?.studioType && !v.suitableStudios.includes(options.studioType)) {
      return false;
    }
    if (options?.gender && v.gender !== options.gender) {
      return false;
    }
    if (options?.providerId && !v.supportedProviders.includes(options.providerId)) {
      return false;
    }
    return true;
  });
}

/**
 * Strict voice profile resolution:
 * Never silently substitutes a singing-only or multi-voice profile into single-voice TTS!
 */
export function resolveVoiceProfileStrict(
  voiceId: string | undefined,
  providerId: string = 'sheelati_hybrid_vocal_dsp'
):
  | { ok: true; profile: StandardizedVoiceProfile }
  | { ok: false; code: 'VOICE_PROFILE_NOT_FOUND' | 'VOICE_PROFILE_UNSUPPORTED'; error: string } {
  const requested = (voiceId || 'male_deep_powerful').trim();
  const profile = findVoiceProfile(requested);
  if (!profile) {
    return {
      ok: false,
      code: 'VOICE_PROFILE_NOT_FOUND',
      error: `ملف الصوت المطلوب («${requested}») غير موجود في السجل المعتمد للأصوات.`,
    };
  }

  if (providerId === 'sheelati_hybrid_vocal_dsp') {
    if (
      profile.availabilityStatus === 'disabled' ||
      !profile.providerVoiceMapping.sheelati_hybrid_vocal_dsp.geminiVoiceName ||
      !profile.supportedProviders.includes(providerId)
    ) {
      return {
        ok: false,
        code: 'VOICE_PROFILE_UNSUPPORTED',
        error:
          profile.disabledReasonAr ||
          `ملف الصوت «${profile.displayNameAr}» مخصص لمحركات الغناء الحقيقي (Lyria 4) ولا يدعم وضع الإلقاء التجريبي (TTS).`,
      };
    }
  } else if (!profile.supportedProviders.includes(providerId)) {
    return {
      ok: false,
      code: 'VOICE_PROFILE_UNSUPPORTED',
      error: `ملف الصوت «${profile.displayNameAr}» غير مدعوم في المزود المحدد (${providerId}).`,
    };
  }

  return { ok: true, profile };
}

export function getVoiceProfileById(voiceId?: string): StandardizedVoiceProfile {
  return findVoiceProfile(voiceId) || STANDARDIZED_VOICE_PROFILES[0];
}
