import { PreviewVariant, ShaylaGenerationParams } from '../providers/types';
import { StructuredShaylaLyrics } from './arabicLyricsEngine';

export type ParameterSupportLevel = 'direct' | 'prompt_approximated' | 'unsupported';

export interface ParameterCapability {
  key: string;
  labelAr: string;
  labelEn: string;
  support: ParameterSupportLevel;
  noteAr: string;
  noteEn: string;
}

export interface StyleDefinition {
  id: string;
  nameAr: string;
  nameEn: string;
  rhythmCueEn: string;
  culturalPromptEn: string;
  defaultBpm: number;
  defaultMaqam: string;
}

export const SAUDI_GULF_STYLES: Record<string, StyleDefinition> = {
  najdi: {
    id: 'najdi',
    nameAr: 'نجدي أصيل',
    nameEn: 'Authentic Najdi',
    rhythmCueEn: 'traditional Najdi Samri & Ardah frame drums (Tar/Daf), synchronized hand claps',
    culturalPromptEn: 'Authentic Saudi Najdi Shayla heritage with resonant desert vocal projection and noble poetic cadence',
    defaultBpm: 96,
    defaultMaqam: 'bayati',
  },
  hijazi: {
    id: 'hijazi',
    nameAr: 'حجازي',
    nameEn: 'Hijazi',
    rhythmCueEn: 'Hijazi Mizmar pulse, Khobaiti frame drums, and melodic Oud ornaments',
    culturalPromptEn: 'Classic Western Saudi Hijazi Shayla featuring expressive Hijaz modal ornaments and warm rhythmic swing',
    defaultBpm: 102,
    defaultMaqam: 'hijaz',
  },
  janoubi: {
    id: 'janoubi',
    nameAr: 'جنوبي (خطوة / عرضة جنوبية)',
    nameEn: 'Southern Saudi (Khatwah)',
    rhythmCueEn: 'Asiri Khatwah rhythmic stride, deep bass drums (Zeer), and call-and-response group claps',
    culturalPromptEn: 'Southern Saudi mountain Shayla inspired by Asiri Khatwah and joyful celebratory group chanting',
    defaultBpm: 108,
    defaultMaqam: 'rast',
  },
  khaleeji: {
    id: 'khaleeji',
    nameAr: 'خليجي حديث',
    nameEn: 'Modern Gulf (Khaleeji)',
    rhythmCueEn: 'Khaleeji Dosari and Rumba Gulf groove, warm sub-bass, studio strings, and crisp percussion',
    culturalPromptEn: 'Modern commercial Gulf Shayla production with polished Riyadh studio sheen, plush strings, and crisp Gulf percussion',
    defaultBpm: 104,
    defaultMaqam: 'nahawand',
  },
  samri: {
    id: 'samri',
    nameAr: 'سامري تراثي',
    nameEn: 'Traditional Samri',
    rhythmCueEn: 'hypnotic Samri 6/8 & 4/4 double-claps, resonant Tar drums, and warm solo Oud',
    culturalPromptEn: 'Deeply nostalgic Saudi Samri Shayla performed in a traditional nocturnal desert Majlis atmosphere',
    defaultBpm: 88,
    defaultMaqam: 'bayati',
  },
  ardah: {
    id: 'ardah',
    nameAr: 'عرضة سعودية حماسية',
    nameEn: 'Saudi Ardah (Heroic)',
    rhythmCueEn: 'commanding Najdi Ardah battle drums (Tathleeth & Takhmir), triumphant unison choir, powerful claps',
    culturalPromptEn: 'Heroic, proud Saudi Ardah Shayla evoking royal heritage, strength, and tribal pride',
    defaultBpm: 118,
    defaultMaqam: 'hijaz',
  },
  traditional_saudi: {
    id: 'traditional_saudi',
    nameAr: 'شيلة سعودية تراثية خالصة',
    nameEn: 'Pure Traditional Saudi Shayla',
    rhythmCueEn: 'minimalist frame drums, organic group claps, and pure vocal focus',
    culturalPromptEn: 'Pure traditional Bedouin Saudi Shayla prioritizing crisp Arabic poetic vocals over sparse organic percussion',
    defaultBpm: 94,
    defaultMaqam: 'bayati',
  },
  modern_gulf: {
    id: 'modern_gulf',
    nameAr: 'توزيع خليجي سينمائي حديث',
    nameEn: 'Modern Cinematic Gulf',
    rhythmCueEn: 'contemporary Gulf percussion, cinematic strings, deep bass, and modern studio synth textures',
    culturalPromptEn: 'High-budget contemporary Saudi/Gulf studio production blending epic cinematic layers with authentic Shayla vocals',
    defaultBpm: 106,
    defaultMaqam: 'kurd',
  },
};

/**
 * Priority 6: Aligned 1:1 with all frontend MOODS IDs (energetic, shaji, sad, luxurious, emotional, festive)
 * plus legacy aliases (proud, celebratory, romantic, epic, calm).
 */
export const MOOD_PROMPTS_EN: Record<string, string> = {
  energetic: 'energetic, driving, exhilarating, bold vocal delivery',
  shaji: 'soulful, yearning, deeply nostalgic Arabic Shaji emotional depth',
  sad: 'melancholic, poignant, longing Shaji emotion with unhurried reflective sustain',
  luxurious: 'royal, majestic, dignified, grand ceremonial Saudi prestige',
  emotional: 'deeply emotional, heartfelt, expressive, soulful Arabic phrasing',
  festive: 'joyful, festive, wedding-ready, uplifting Gulf celebration energy',
  // Legacy aliases kept for backwards compatibility
  proud: 'proud, majestic, dignified, commanding Saudi vocal presence',
  celebratory: 'joyful, festive, wedding-ready, uplifting Gulf celebration energy',
  romantic: 'tender, romantic, warm, intimate melodic delivery',
  epic: 'cinematic, grand, heroic, anthem-scale orchestral & percussion impact',
  calm: 'serene, contemplative, nocturnal desert calm, smooth unhurried pacing',
};

export const INSTRUMENT_PROMPTS_EN: Record<string, string> = {
  oud: 'expressive Arabic Oud',
  daf: 'traditional Saudi Daf & Tar frame drums',
  drums: 'deep traditional Saudi drums (Tabl / Zeer)',
  traditional_percussion: 'authentic Gulf percussion (Tar, Mirwas, Zeer)',
  claps: 'synchronized Saudi group hand claps',
  strings: 'lush Arabic string ensemble',
  bass: 'deep warm modern bassline',
  synthesizers: 'subtle contemporary studio synth pads',
  cinematic_layers: 'wide cinematic atmospheric risers and orchestral swells',
  gulf_rhythms: 'signature Khaleeji/Dosari/Khubaiti rhythmic groove',
  nay: 'breathy desert Nay flute',
  rababa: 'traditional Bedouin Rababa',
};

export const MAQAM_PROMPTS_EN: Record<string, string> = {
  bayati: 'Arabic Maqam Bayati (authentic microtonal Gulf soul)',
  hijaz: 'Arabic Maqam Hijaz (dramatic augmented-second desert character)',
  rast: 'Arabic Maqam Rast (noble, proud, uplifting classical scale)',
  saba: 'Arabic Maqam Saba (deeply emotional, melancholic Shaji character)',
  nahawand: 'Arabic Maqam Nahawand (modern expressive minor tonality)',
  kurd: 'Arabic Maqam Kurd (smooth contemporary Gulf melodic feel)',
  ajam: 'Arabic Maqam Ajam (bright celebratory major feel)',
};

export interface VariantMusicalDirection {
  variant: PreviewVariant;
  labelAr: string;
  labelEn: string;
  styleDescriptionAr: string;
  styleDescriptionEn: string;
  targetBpm: number;
  targetMaqam: string;
  targetRegionalStyle: string;
  providerPromptEn: string;
}

/**
 * Priority 6 Fixes:
 * 1. NEVER silently overrides the user's selected regionalStyle in Variants B or C!
 * 2. Computes targetBpm ONCE cleanly (no double-offset in demoAudioSynth.ts!).
 * 3. Maps ALL frontend mood IDs (including shaji, luxurious, festive).
 */
export function buildVariantMusicalDirection(
  variant: PreviewVariant,
  params: ShaylaGenerationParams,
  structuredLyrics?: StructuredShaylaLyrics
): VariantMusicalDirection {
  const userRegionalStyle = params.regionalStyle || 'najdi';
  const styleDef = SAUDI_GULF_STYLES[userRegionalStyle] || SAUDI_GULF_STYLES.najdi;
  const moodEn = MOOD_PROMPTS_EN[params.mood] || MOOD_PROMPTS_EN.luxurious;
  const targetMaqam = params.maqam || styleDef.defaultMaqam;
  const maqamEn = MAQAM_PROMPTS_EN[targetMaqam] || MAQAM_PROMPTS_EN.bayati;
  const noMusic = params.category === 'no_music';
  const baseBpm = Math.max(65, Math.min(150, Number(params.bpm) || styleDef.defaultBpm));

  const activeInstruments = (params.instruments || [])
    .filter((i) => i.intensity > 5)
    .map((i) => `${INSTRUMENT_PROMPTS_EN[i.id] || i.id} (${i.intensity}% presence)`)
    .join(', ');

  const instrumentLine = noMusic
    ? 'Strictly vocal-focused Saudi Shayla with zero melodic instruments; only subtle rhythmic frame drums/claps when enabled'
    : activeInstruments || styleDef.rhythmCueEn;

  const dialectNote = structuredLyrics?.detectedDialectEn || params.dialect || 'Saudi Najdi / Gulf Arabic';
  const isDoubleTracking =
    params.performanceType === 'double_tracking' ||
    params.performanceType === 'stereo_doubling';
  const perfNote = isDoubleTracking
    ? 'solo Saudi male narrator with stereo double-tracking DSP widening'
    : 'expressive solo Saudi male Shayla narrator';

  if (variant === 'A') {
    const targetBpm = baseBpm;
    return {
      variant: 'A',
      labelAr: `النسخة أ — توزيع ${styleDef.nameAr} تراثي أصيل`,
      labelEn: `Preview A — Traditional ${styleDef.nameEn}`,
      styleDescriptionAr: `توزيع ${styleDef.nameAr} أصيل يلتزم بسرعة ${targetBpm} BPM ومقام (${targetMaqam}) للآلات الخلفية مع إبراز العود والدف والصفقة.`,
      styleDescriptionEn: `Authentic ${styleDef.nameEn} arrangement at exact ${targetBpm} BPM with Maqam (${targetMaqam}) backing Oud, frame drums, and claps.`,
      targetBpm,
      targetMaqam,
      targetRegionalStyle: userRegionalStyle,
      providerPromptEn: [
        `Create a traditional Saudi Shayla (شيلة سعودية تراثية) in ${dialectNote}.`,
        `Style: ${styleDef.culturalPromptEn}.`,
        `Scale/Feel: ${maqamEn}. Mood: ${moodEn}. Tempo: ${targetBpm} BPM.`,
        `Vocals: ${perfNote}, clear Arabic poetic diction.`,
        `Instrumentation: ${instrumentLine}.`,
        `Mix: warm natural Majlis acoustics, studio clarity, zero distortion.`,
      ].join(' '),
    };
  }

  if (variant === 'B') {
    const targetBpm = Math.max(68, Math.min(152, baseBpm + 4));
    return {
      variant: 'B',
      labelAr: `النسخة ب — توزيع ${styleDef.nameAr} حديث متوازن`,
      labelEn: `Preview B — Modern Studio ${styleDef.nameEn}`,
      styleDescriptionAr: `توزيع استوديوي حديث يحافظ على أسلوب (${styleDef.nameAr}) ومقام (${targetMaqam}) للآلات بسرعة ${targetBpm} BPM مع وتريات دافئة وبيس متوازن.`,
      styleDescriptionEn: `Modern studio arrangement preserving ${styleDef.nameEn} rhythm and Maqam (${targetMaqam}) backing at ${targetBpm} BPM with warm strings and balanced bass.`,
      targetBpm,
      targetMaqam,
      targetRegionalStyle: userRegionalStyle, // Preserved — never silently overridden!
      providerPromptEn: [
        `Create a modern commercial Gulf Shayla preserving ${styleDef.nameEn} style in ${dialectNote}.`,
        `Style: Contemporary Riyadh studio arrangement respecting ${styleDef.culturalPromptEn}.`,
        `Scale/Feel: ${maqamEn}. Mood: ${moodEn}. Tempo: ${targetBpm} BPM.`,
        `Vocals: ${perfNote}, smooth modern poetic flow, high clarity.`,
        `Instrumentation: ${noMusic ? instrumentLine : `${instrumentLine}, plush studio strings, warm sub-bass`}.`,
        `Mix: commercial studio sheen, wide stereo image, lush hall reverb.`,
      ].join(' '),
    };
  }

  // Variant C — Energetic Professional Shayla (still preserves user's regionalStyle!)
  const targetBpm = Math.max(74, Math.min(155, baseBpm + 10));
  return {
    variant: 'C',
    labelAr: `النسخة ج — توزيع ${styleDef.nameAr} حماسي ممتد`,
    labelEn: `Preview C — Energetic ${styleDef.nameEn} Arrangement`,
    styleDescriptionAr: `توزيع حماسي عالي الطاقة يحافظ على أسلوب (${styleDef.nameAr}) ومقام (${targetMaqam}) بسرعة ${targetBpm} BPM مع تضعيف صوتي ستيريو (Double Tracking) وإيقاع بارز.`,
    styleDescriptionEn: `High-energy ${styleDef.nameEn} production at ${targetBpm} BPM with prominent percussion and stereo double-tracking vocal widening.`,
    targetBpm,
    targetMaqam,
    targetRegionalStyle: userRegionalStyle, // Preserved — never silently overridden!
    providerPromptEn: [
      `Create an energetic Saudi Shayla preserving ${styleDef.nameEn} identity in ${dialectNote}.`,
      `Style: High-energy festive rendition of ${styleDef.culturalPromptEn}.`,
      `Scale/Feel: ${maqamEn}. Mood: ${moodEn}, energetic, elevated projection. Tempo: ${targetBpm} BPM.`,
      `Vocals: ${perfNote}, strong projection with stereo doubling presence.`,
      `Instrumentation: ${noMusic ? instrumentLine : `${instrumentLine}, punchy percussion and energetic bass pulse`}.`,
      `Mix: punchy arena-scale clarity and vibrant celebration energy.`,
    ].join(' '),
  };
}

/**
 * Priority 6: Complete Control Accuracy Classification for the UI & Audit.
 * Clearly distinguishes Directly Implemented, Prompt-Approximated, and Unsupported controls.
 */
export function getControlAccuracyMatrix(): ParameterCapability[] {
  return [
    {
      key: 'bpm',
      labelAr: 'سرعة الإيقاع الدقيقة (BPM)',
      labelEn: 'Exact Tempo (BPM)',
      support: 'direct',
      noteAr: 'تُطبّق السرعة الدقيقة مباشرة على شبكة الإيقاع والعود في محرك DSP بدون إزاحة مزدوجة.',
      noteEn: 'Applied directly to the 16-step DSP percussion & Oud clock with zero double-offset.',
    },
    {
      key: 'regionalStyle',
      labelAr: 'الأسلوب الإقليمي والإيقاع الخليجي',
      labelEn: 'Regional Style & Gulf Rhythm Pattern',
      support: 'direct',
      noteAr: 'يُحافظ على الأسلوب المختار في جميع النسخ A/B/C ويُحدد نمط الدف والصفقة والعود.',
      noteEn: 'Preserved faithfully across Variants A/B/C and drives exact 16-step Gulf rhythm patterns.',
    },
    {
      key: 'instruments_dsp',
      labelAr: 'شدة الآلات (العود، الدف، الطبول، الصفقة، الوتريات، البيس)',
      labelEn: 'Instrument Sliders (Oud, Daf, Drums, Claps, Strings, Bass)',
      support: 'direct',
      noteAr: 'مربوطة مباشرة بمستويات المكساج في محرك DSP وتغيّر الصوت الناتج فعلياً.',
      noteEn: 'Directly wired to DSP stem gains in SheelatiHybridAdapter and audibly shapes output.',
    },
    {
      key: 'maqam_backing',
      labelAr: 'المقام العربي (الآلات الموسيقية الخلفية فقط)',
      labelEn: 'Arabic Maqam (Backing Instruments Only)',
      support: 'direct',
      noteAr: 'العود والوتريات والبيس تلتزم بدقة بالمقام العربي ربع التون — بينما الإلقاء الصوتي بـ Gemini TTS لا يلتزم بالمقام اللحني.',
      noteEn: 'Oud, strings, and bass follow exact quarter-tone Maqam ratios; Gemini TTS speech vocals do NOT sing in Maqam.',
    },
    {
      key: 'reverb_echo_stereo_balance',
      labelAr: 'الـ Reverb والصدى واتساع الستيريو وتوازن الصوت',
      labelEn: 'Reverb, Echo, Stereo Width & Vocal Balance',
      support: 'direct',
      noteAr: 'مؤثرات DSP حقيقية (Schroeder Reverb, Ping-Pong Echo, M/S Width, Auto-Ducking).',
      noteEn: 'Real DSP processing chains directly applied during WAV synthesis.',
    },
    {
      key: 'stereo_doubling',
      labelAr: 'مؤثر التضعيف الستيريو (Double Tracking / Stereo Doubling)',
      labelEn: 'Double Tracking / Stereo Doubling DSP',
      support: 'direct',
      noteAr: 'مؤثر تأخير ستيريو (18ms/29ms) لتفخيم الصوت الفردي — وليس كورالاً جماعياً حقيقياً.',
      noteEn: 'Stereo micro-delay doubling effect on solo voice — explicitly NOT a genuine multi-singer group chorus.',
    },
    {
      key: 'mood_dialect_voice_style',
      labelAr: 'المزاج واللهجة وأسلوب الإلقاء الصوتي',
      labelEn: 'Mood, Dialect & Vocal Delivery Style',
      support: 'prompt_approximated',
      noteAr: 'تُوجّه نصياً إلى Gemini TTS عبر speechMetadata.style مع نتائج تقريبية حسب الإلقاء.',
      noteEn: 'Guided via Gemini TTS speechMetadata.style prompts (approximate delivery, not melodic singing).',
    },
    {
      key: 'synthesizers',
      labelAr: 'السنثسايزر العصري (Synthesizers)',
      labelEn: 'Modern Synthesizers',
      support: 'unsupported',
      noteAr: 'لا يوجد مسار سنثسايزر منفصل في محرك DSP الحالي — معطّل بوضوح في الواجهة.',
      noteEn: 'No dedicated synth engine exists in current DSP — explicitly disabled/labeled in UI.',
    },
    {
      key: 'step5_arrangement_controls',
      labelAr: 'ضوابط المقدمة الآلية ودخول الصوت وتكرار اللازمة ونهاية الشيلة',
      labelEn: 'Intro Length, Instrumental Intro, Vocal Entrance, Chorus Repetition & Outro Style',
      support: 'unsupported',
      noteAr: 'غير مربوطة بعد بمحرك الترتيب الزمني الحالي — معطّلة ومصنّفة بوضوح كعناصر للمراحل القادمة.',
      noteEn: 'Not yet wired to timeline arrangement engine — explicitly disabled/labeled as upcoming.',
    },
    {
      key: 'group_chorus_singing',
      labelAr: 'الغناء اللحني الكامل والكورال الجماعي الحقيقي',
      labelEn: 'True Melodic AI Singing & Genuine Multi-Voice Choir',
      support: 'unsupported',
      noteAr: 'يتطلب تفعيل مزود غناء بالذكاء الاصطناعي مدفوع (مثل Google Lyria 3) بعد موافقة الإدارة.',
      noteEn: 'Requires enabling a paid AI singing music provider after explicit admin approval.',
    },
  ];
}

export function getProviderParameterCapabilities(providerId: string): ParameterCapability[] {
  if (providerId === 'google_lyria_4') {
    return [
      {
        key: 'true_full_song_singing',
        labelAr: 'غناء حقيقي كامل بالكلمات واللحن والتنفس والتوزيع',
        labelEn: 'Full Song Generation (True Singing + Arrangement)',
        support: 'direct',
        noteAr: 'يولّد Lyria 4 صوت مغنٍ يؤدي الكلمات العربية فعلياً مع اللحن والإيقاع والتوزيع في عملية واحدة متكاملة.',
        noteEn: 'Generates genuine singing vocals with melody, breathing, lyrics, and arrangement in one cohesive pass.',
      },
      {
        key: 'multi_turn_section_editing',
        labelAr: 'إعادة توليد مقطع محدد، تمديد الأغنية، وعزل المسارات (Stems)',
        labelEn: 'Multi-Turn Section Inpainting, Extension & Stem Control',
        support: 'direct',
        noteAr: 'مدعوم مباشرة عبر previous_interaction_id مع الحفاظ على هوية صوت المغني عبر الجولات.',
        noteEn: 'Directly supported via previous_interaction_id while preserving singer voice identity across edits.',
      },
      {
        key: 'studio_wav_output',
        labelAr: 'تصدير MP3 أو WAV استوديوي (حتى ٥ دقائق)',
        labelEn: 'Studio MP3 / Opt-in WAV Output (Up to 5 Min)',
        support: 'direct',
        noteAr: 'إخراج مباشر بصيغة MP3 أو WAV مع علامة SynthID المائية.',
        noteEn: 'Direct MP3 or WAV output up to 5 minutes with SynthID watermarking.',
      },
      {
        key: 'gulf_dialect_maqam',
        labelAr: 'اللهجة الخليجية والمقامات العربية ربع التون',
        labelEn: 'Gulf Dialect & Microtonal Arabic Maqam',
        support: 'prompt_approximated',
        noteAr: 'تُوجَّه عبر الوصف التفصيلي والتشكيل والتنقيح متعدد الجولات وتتطلب اختباراً سمعياً عند التفعيل.',
        noteEn: 'Guided via prompt engineering, Arabic Tashkeel, and multi-turn refinement.',
      },
    ];
  }

  if (providerId === 'google_lyria_3') {
    return [
      {
        key: 'arabic_vocals_lyrics',
        labelAr: 'غناء كلمات عربية مخصصة (أحادي الجولة)',
        labelEn: 'Custom Arabic Lyrics & Vocals (Single-Turn)',
        support: 'prompt_approximated',
        noteAr: 'يدعم Lyria 3.5 / 3 Clip غناء الكلمات المخصصة حتى ٣ دقائق (أو ٣٠ ثانية للمعاينة السريعة).',
        noteEn: 'Lyria 3.5 / 3 Clip accepts custom lyrics up to ~3 min (or 30s quick preview clips).',
      },
      {
        key: 'audio_format_48khz',
        labelAr: 'جودة صوت استوديو 48kHz MP3',
        labelEn: '48 kHz Stereo MP3 Output',
        support: 'direct',
        noteAr: 'إخراج مباشر بصيغة MP3 عالية الجودة مع علامة SynthID المائية.',
        noteEn: 'Direct 48 kHz stereo MP3 output with SynthID watermarking.',
      },
      {
        key: 'gulf_dialect_shayla',
        labelAr: 'اللهجة الخليجية وأسلوب الشيلة السعودية',
        labelEn: 'Gulf Dialect & Saudi Shayla Style',
        support: 'prompt_approximated',
        noteAr: 'يُوجَّه عبر الوصف الموسيقي التفصيلي والتشكيل الاختياري.',
        noteEn: 'Guided via musical prompt engineering & optional Tashkeel.',
      },
      {
        key: 'arabic_maqam_bpm',
        labelAr: 'المقام العربي والسرعة الدقيقة (BPM)',
        labelEn: 'Arabic Maqam & Exact BPM',
        support: 'prompt_approximated',
        noteAr: 'توجيه نصي تقريبي ضمن موجه Lyria 3.5.',
        noteEn: 'Maqam microtones and BPM are prompt-approximated.',
      },
    ];
  }

  if (providerId === 'elevenlabs_music') {
    return [
      {
        key: 'arabic_vocals_lyrics',
        labelAr: 'غناء متعدد اللغات (العربية خارج اللغات المحسّنة رسمياً)',
        labelEn: 'Multilingual Vocals (Arabic Approximate)',
        support: 'prompt_approximated',
        noteAr: 'اللغات المحسّنة رسمياً هي en/es/de/ja؛ يُوصى به كاحتياطي أو للنسخ الموسيقية المرخصة.',
        noteEn: 'Officially optimized for en/es/de/ja; best used as fallback or for licensed instrumentals.',
      },
      {
        key: 'duration_ms',
        labelAr: 'تحديد المدة الزمنية بدقة + خيار النسخة الآلية',
        labelEn: 'Exact Duration Control (ms) & force_instrumental',
        support: 'direct',
        noteAr: 'يدعم معامل music_length_ms (حتى ١٠ دقائق) وforce_instrumental مباشرة.',
        noteEn: 'Direct music_length_ms (up to 10 min) and force_instrumental parameters.',
      },
      {
        key: 'gulf_dialect_shayla',
        labelAr: 'أسلوب الشيلة السعودية والمقامات الخليجية',
        labelEn: 'Saudi Shayla Style & Gulf Maqams',
        support: 'prompt_approximated',
        noteAr: 'توجيه نصي تقريبي عبر وصف الأسلوب والإيقاعات الخليجية.',
        noteEn: 'Prompt-approximated via Gulf rhythm & vocal style descriptors.',
      },
    ];
  }

  return getControlAccuracyMatrix();
}
