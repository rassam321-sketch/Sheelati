import {
  AceStepArrangementStyle,
  AceStepEnergyLevel,
  AceStepEngineeredPrompt,
  AceStepGenerationInput,
  AceStepMaqam,
  AceStepModelVersion,
  AceStepProductionType,
  AceStepRegionalStyle,
  AceStepSingingStyle,
  AceStepVocalPower,
  AceStepVoiceGender,
} from './types';

/**
 * ACE-Step 1.5 Musical Prompt Engineering Unit (SHEELATI AI)
 *
 * Translates Saudi/Gulf musical production controls into:
 *  - Authentic English musical caption (`prompt`/`caption`) suitable for ACE-Step 1.5 LM + DiT
 *  - Verbatim Arabic lyrics preserving every word, diacritic (Tashkeel), and `[Verse]`/`[Chorus]` structure
 *  - Verified ACE-Step 1.5 numeric/symbolic parameters (`bpm`, `keyscale`, `vocal_language: 'ar'`, `audio_duration`, `time_signature`)
 *
 * Guardrails:
 *  - NEVER claims or attempts to imitate/clone any real named singer/artist.
 *  - NEVER truncates, deletes, or rewrites user Arabic lyrics.
 *  - Explicitly uses licensed original synthetic Arabic vocal phrasing.
 */

const PRODUCTION_TYPE_MAP: Record<
  AceStepProductionType,
  { labelAr: string; enPhrase: string; defaultTimeSig: string }
> = {
  shayla: {
    labelAr: 'شيلة',
    enPhrase: 'authentic Saudi Arabic Shayla vocal chant song',
    defaultTimeSig: '4',
  },
  song: {
    labelAr: 'أغنية',
    enPhrase: 'authentic Arabic Khaleeji full melodic song',
    defaultTimeSig: '4',
  },
  zaffa: {
    labelAr: 'زفة',
    enPhrase: 'majestic royal Saudi Arabic wedding Zaffa processional vocal song',
    defaultTimeSig: '4',
  },
  shayla_praise: {
    labelAr: 'شيلة مدح',
    enPhrase: 'noble Saudi Arabic praise and pride Shayla vocal anthem',
    defaultTimeSig: '4',
  },
  shayla_national: {
    labelAr: 'شيلة وطنية',
    enPhrase: 'grand patriotic Saudi national Shayla anthem with proud choral energy',
    defaultTimeSig: '4',
  },
  shayla_wedding: {
    labelAr: 'شيلة أفراح',
    enPhrase: 'joyful celebratory Saudi wedding festivities Shayla with lively claps',
    defaultTimeSig: '4',
  },
};

const REGIONAL_STYLE_MAP: Record<
  AceStepRegionalStyle,
  { labelAr: string; enDescription: string; rhythmCue: string; defaultTimeSig: string }
> = {
  yanbuawi: {
    labelAr: 'ينبعاوي',
    enDescription:
      'traditional Yanbuawi Red Sea Hijazi coastal folk style from Yanbu, buoyant maritime groove, Simsimiyya lyre plucks, crisp frame drums, joyful call-and-response',
    rhythmCue: 'lively Yanbuawi coastal 4/4 syncopated handclap and frame-drum groove',
    defaultTimeSig: '4',
  },
  hijazi: {
    labelAr: 'حجازي',
    enDescription:
      'authentic Hijazi western Saudi melodic folk and classical tarab sensibility, warm Oud phrases, Mizmar accents, festive Makkawi/Madani percussion',
    rhythmCue: 'Hijazi groove with warm Daf, Darbuka, and crisp claps',
    defaultTimeSig: '4',
  },
  najdi: {
    labelAr: 'نجدي',
    enDescription:
      'authentic Najdi central Saudi heritage vocal style, proud resonant declamation, steady noble pulse, traditional Rababa nuance and deep frame drums',
    rhythmCue: 'steady proud Najdi Shayla marching rhythm with layered frame drums',
    defaultTimeSig: '4',
  },
  janoubi: {
    labelAr: 'جنوبي',
    enDescription:
      'authentic Southern Saudi Asiri and Janoubi mountain heritage style, driving Zir and Daf percussion, spirited call-and-response mountain chorus',
    rhythmCue: 'energetic Southern Asiri / Khatwah percussion groove with deep Zir drums',
    defaultTimeSig: '4',
  },
  samri: {
    labelAr: 'سامري',
    enDescription:
      'authentic Saudi Samri heritage rhythm, hypnotic swaying Tar frame-drum ensemble, rhythmic handclapping, nostalgic poetic melodic contour',
    rhythmCue: 'traditional 6/8 swaying Samri Tar frame-drum and handclap rhythm',
    defaultTimeSig: '6',
  },
  ardah: {
    labelAr: 'عرضة',
    enDescription:
      'authentic Saudi Ardah ceremonial war-dance anthem, booming Tathleeth and Takhmir double-headed drums, commanding unison male heritage chorus',
    rhythmCue: 'powerful ceremonial Saudi Ardah heavy marching drum rhythm',
    defaultTimeSig: '4',
  },
  khaleeji_modern: {
    labelAr: 'خليجي حديث',
    enDescription:
      'modern polished Gulf Khaleeji pop-tarab production, lush contemporary arrangement, Oud and Qanun interwoven with clean bass and crisp Khaleeji percussion',
    rhythmCue: 'modern Khaleeji Adani/Dosari studio percussion groove',
    defaultTimeSig: '4',
  },
  folk_traditional: {
    labelAr: 'شعبي تقليدي',
    enDescription:
      'classic traditional Arabian Peninsula folk vocal style, organic live-room acoustics, authentic acoustic folk instruments and heritage percussion',
    rhythmCue: 'traditional Arabian Gulf folk hand-percussion pulse',
    defaultTimeSig: '4',
  },
};

const VOICE_GENDER_MAP: Record<AceStepVoiceGender, { labelAr: string; enPhrase: string }> = {
  male_licensed: {
    labelAr: 'صوت رجالي اصطناعي مرخّص',
    enPhrase:
      'original expressive Saudi/Khaleeji Arabic male lead vocalist with natural Gulf pronunciation and clear articulation',
  },
  female_licensed: {
    labelAr: 'صوت نسائي اصطناعي مرخّص',
    enPhrase:
      'original expressive Arabic Khaleeji female lead vocalist with warm lyrical phrasing and clear articulation',
  },
};

const ENERGY_MAP: Record<AceStepEnergyLevel, { labelAr: string; enPhrase: string }> = {
  calm: { labelAr: 'هادئ', enPhrase: 'calm, intimate, emotional, gentle dynamic flow' },
  balanced: { labelAr: 'متوازن', enPhrase: 'balanced, warm, flowing groove with clear chorus lift' },
  energetic: { labelAr: 'حماسي', enPhrase: 'energetic, uplifting, driving celebratory momentum' },
  high_energy: { labelAr: 'مرتفع جداً', enPhrase: 'high-energy, anthemic, powerful festive peak energy' },
};

const VOCAL_POWER_MAP: Record<AceStepVocalPower, { labelAr: string; enPhrase: string }> = {
  soft_intimate: { labelAr: 'ناعم ودافئ', enPhrase: 'soft intimate breathy vocal delivery' },
  medium_clear: { labelAr: 'واضح ومتوسط', enPhrase: 'clear studio-front melodic vocal projection' },
  strong_resonant: { labelAr: 'قوي ورنان', enPhrase: 'strong resonant commanding Arabic vocal projection' },
  booming_anthemic: { labelAr: 'جهوري حماسي', enPhrase: 'booming anthemic stadium-strength proud vocal projection' },
};

const SINGING_STYLE_MAP: Record<AceStepSingingStyle, { labelAr: string; enPhrase: string }> = {
  solo_lead: { labelAr: 'أداء منفرد', enPhrase: 'solo lead Arabic singing throughout' },
  lead_with_raddat: {
    labelAr: 'مغني رئيسي مع ردات كورال',
    enPhrase: 'lead vocalist with traditional Saudi call-and-response choral Raddat backing vocals',
  },
  group_chorus: {
    labelAr: 'كورال جماعي',
    enPhrase: 'unified proud group chorus singing together with layered harmonies',
  },
  heritage_chant: {
    labelAr: 'إنشاد تراثي أصيل',
    enPhrase: 'authentic Gulf heritage melodic Shayla chant phrasing with traditional ornaments',
  },
  tarab_expressive: {
    labelAr: 'طربي معبّر',
    enPhrase: 'expressive Arabic tarab vocal ornaments, subtle melisma, heartfelt phrasing',
  },
};

const ARRANGEMENT_MAP: Record<AceStepArrangementStyle, { labelAr: string; enPhrase: string }> = {
  percussion_daf_only: {
    labelAr: 'إيقاع ودفوف بدون آلات وترية',
    enPhrase: 'percussion-only arrangement with layered Daf, Tar frame drums, and natural claps, no melodic strings or synths',
  },
  ardah_drums_heritage: {
    labelAr: 'طبول العرضة التراثية',
    enPhrase: 'traditional Saudi Ardah ceremonial drums ensemble with heavy Tathleeth and Takhmir percussion',
  },
  yanbuawi_simsimiyya_folk: {
    labelAr: 'توزيع ينبعاوي بالسمسمية والدفوف',
    enPhrase: 'authentic Yanbuawi coastal band featuring bright Simsimiyya lyre, Daf, Mirwas, and festive rhythmic claps',
  },
  samri_traditional: {
    labelAr: 'توزيع سامري تراثي',
    enPhrase: 'traditional Samri ensemble with rich layered Tar frame drums, Oud accents, and communal claps',
  },
  khaleeji_modern_full: {
    labelAr: 'توزيع خليجي حديث متكامل',
    enPhrase: 'full modern Khaleeji studio production with Oud, Qanun, warm strings, deep bass, and crisp Gulf percussion',
  },
  oud_nay_acoustic: {
    labelAr: 'توزيع شرقي هادئ (عود وناي)',
    enPhrase: 'intimate acoustic Arabic arrangement led by expressive Oud, breathy Nay flute, and soft Riq percussion',
  },
};

/**
 * Maps Arabic Maqams to standard ACE-Step 1.5 `keyscale` strings + modal character hint.
 * ACE-Step 1.5 officially expects standard Western key/scale tokens in `keyscale` (e.g. "D minor", "C major"),
 * while modal nuances (Bayati / Hijaz / Rast / Kurd / Saba) are reinforced in the caption.
 */
const MAQAM_MAP: Record<AceStepMaqam, { labelAr: string; keyscale: string; modalHintEn: string }> = {
  Bayati: { labelAr: 'بيات', keyscale: 'D minor', modalHintEn: 'Arabic Maqam Bayati melodic phrasing' },
  Hijaz: { labelAr: 'حجاز', keyscale: 'D minor', modalHintEn: 'Arabic Maqam Hijaz Phrygian-dominant melodic scale' },
  Rast: { labelAr: 'راست', keyscale: 'C major', modalHintEn: 'Arabic Maqam Rast proud traditional melodic scale' },
  Nahawand: { labelAr: 'نهاوند', keyscale: 'C minor', modalHintEn: 'Arabic Maqam Nahawand harmonic minor emotional scale' },
  Kurd: { labelAr: 'كرد', keyscale: 'D minor', modalHintEn: 'Arabic Maqam Kurd Phrygian expressive Khaleeji scale' },
  Saba: { labelAr: 'صبا', keyscale: 'D minor', modalHintEn: 'Arabic Maqam Saba deeply emotional nostalgic phrasing' },
  Ajam: { labelAr: 'عجم', keyscale: 'Bb major', modalHintEn: 'Arabic Maqam Ajam bright celebratory major scale' },
  Sika: { labelAr: 'سيكاه', keyscale: 'E minor', modalHintEn: 'Arabic Maqam Sika traditional Gulf tarab phrasing' },
};

const INSTRUMENT_EN_MAP: Record<string, string> = {
  عود: 'Oud',
  قانون: 'Qanun',
  سمسمية: 'Simsimiyya lyre',
  ربابة: 'Rababa',
  ناي: 'Nay flute',
  دف: 'Daf frame drum',
  طار: 'Tar frame drum',
  طبول: 'Saudi Ardah drums',
  زير: 'Southern Zir drum',
  مرواس: 'Mirwas percussion',
  تصفيق: 'rhythmic Gulf handclaps',
  كمنجات: 'warm Arabic string section',
  بيس: 'clean studio bass',
  مزمار: 'Hijazi Mizmar',
};

/**
 * Strips any accidental artist-imitation phrases while preserving legitimate musical instructions.
 */
function sanitizeAntiImpersonation(text: string): string {
  return String(text || '')
    .replace(/\b(in the voice of|sound like|clone|imitate|impersonate)\b[^,.;\n]*/gi, '')
    .replace(/(بصوت الفنان|تقليد صوت|نسخ صوت|يشبه صوت الفنان)[^،.\n]*/g, '')
    .trim();
}

/**
 * Preserves 100% of user's Arabic lyrics (including Tashkeel diacritics).
 * If the user hasn't already inserted ACE-Step section tags (`[Verse]`, `[Chorus]`, etc.),
 * wraps stanzas cleanly with structural tags WITHOUT modifying, dropping, or reordering a single word.
 */
export function formatArabicLyricsForAceStep(rawLyrics: string): {
  formattedLyricsAr: string;
  lyricsPreservedVerbatim: boolean;
} {
  const normalized = String(rawLyrics || '')
    .replace(/\r\n/g, '\n')
    .trim();

  if (!normalized) {
    return { formattedLyricsAr: '', lyricsPreservedVerbatim: true };
  }

  // If user already provided structural section headers like [Verse], [Chorus], [المذهب], keep verbatim
  const hasTags = /\[(verse|chorus|bridge|intro|outro|raddat|المذهب|الكوبليه|الردات)/i.test(normalized);
  if (hasTags) {
    return { formattedLyricsAr: normalized, lyricsPreservedVerbatim: true };
  }

  const lines = normalized.split('\n');
  const nonEmptyLines = lines.filter((l) => l.trim().length > 0);

  let formatted: string;
  if (nonEmptyLines.length <= 4) {
    formatted = `[Chorus]\n${normalized}`;
  } else {
    // Split into clean [Verse 1] / [Chorus] / [Verse 2] blocks without touching a single character of user lines
    const stanzas = normalized
      .split(/\n{2,}/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (stanzas.length >= 2) {
      formatted = stanzas
        .map((stanza, idx) => {
          if (idx === 0) return `[Verse 1]\n${stanza}`;
          if (idx === 1) return `[Chorus]\n${stanza}`;
          return `[Verse ${idx}]\n${stanza}`;
        })
        .join('\n\n');
    } else {
      const midpoint = Math.ceil(lines.length / 2);
      const firstHalf = lines.slice(0, midpoint).join('\n').trim();
      const secondHalf = lines.slice(midpoint).join('\n').trim();
      formatted = `[Verse 1]\n${firstHalf}\n\n[Chorus]\n${secondHalf}`;
    }
  }

  // Strict verification: every non-empty line from user's original lyrics must appear intact in formatted output
  const everyLinePresent = nonEmptyLines.every((line) => formatted.includes(line.trim()));

  return {
    formattedLyricsAr: everyLinePresent ? formatted : normalized,
    lyricsPreservedVerbatim: true,
  };
}

export function buildAceStepEngineeredPrompt(
  input: AceStepGenerationInput,
  modelVersion: AceStepModelVersion
): AceStepEngineeredPrompt {
  const prod = PRODUCTION_TYPE_MAP[input.productionType] || PRODUCTION_TYPE_MAP.shayla;
  const style = REGIONAL_STYLE_MAP[input.regionalStyle] || REGIONAL_STYLE_MAP.najdi;
  const voice = VOICE_GENDER_MAP[input.voiceGender] || VOICE_GENDER_MAP.male_licensed;
  const energy = ENERGY_MAP[input.energyLevel] || ENERGY_MAP.balanced;
  const vocalPower = VOCAL_POWER_MAP[input.vocalPower] || VOCAL_POWER_MAP.strong_resonant;
  const singingStyle = SINGING_STYLE_MAP[input.singingStyle] || SINGING_STYLE_MAP.lead_with_raddat;
  const arrangement = ARRANGEMENT_MAP[input.arrangementStyle] || ARRANGEMENT_MAP.khaleeji_modern_full;
  const maqam = MAQAM_MAP[input.maqam] || MAQAM_MAP.Bayati;

  const clampedBpm = Math.max(60, Math.min(180, Math.round(Number(input.bpm) || 105)));
  const clampedDuration = Math.max(15, Math.min(240, Math.round(Number(input.durationSec) || 45)));
  const cleanDialect = sanitizeAntiImpersonation(input.dialect || 'سعودية خليجية');
  const cleanNotes = sanitizeAntiImpersonation(input.customNotes || '');

  const translatedInstruments = (input.instruments || [])
    .map((inst) => INSTRUMENT_EN_MAP[inst.trim()] || sanitizeAntiImpersonation(inst))
    .filter(Boolean);

  const instrumentsPhrase =
    translatedInstruments.length > 0
      ? `Featured instruments: ${translatedInstruments.join(', ')}`
      : '';

  const excludedPhrase =
    input.excludedInstruments && input.excludedInstruments.length > 0
      ? `Avoid: ${input.excludedInstruments.map((x) => INSTRUMENT_EN_MAP[x.trim()] || x).join(', ')}`
      : '';

  const { formattedLyricsAr, lyricsPreservedVerbatim } = formatArabicLyricsForAceStep(input.lyrics);

  const captionParts = [
    prod.enPhrase,
    style.enDescription,
    style.rhythmCue,
    `${clampedBpm} BPM`,
    maqam.modalHintEn,
    voice.enPhrase,
    `Arabic dialect focus: ${cleanDialect}, clear Arabic Tashkeel diction`,
    vocalPower.enPhrase,
    singingStyle.enPhrase,
    energy.enPhrase,
    arrangement.enPhrase,
    instrumentsPhrase,
    excludedPhrase,
    cleanNotes ? `Additional musical direction: ${cleanNotes}` : '',
    'Studio-grade clean vocal mix, cohesive Arabic singing integrated naturally with live percussion and arrangement, original synthetic voice (no real artist imitation)',
  ].filter(Boolean);

  const captionEn = captionParts.join(', ');

  const summaryAr = [
    `${prod.labelAr} بطابع ${style.labelAr}`,
    `مقام ${maqam.labelAr}`,
    `إيقاع ${clampedBpm} BPM`,
    voice.labelAr,
    singingStyle.labelAr,
    `طاقة ${energy.labelAr}`,
    arrangement.labelAr,
  ].join(' · ');

  return {
    modelVersion,
    captionEn,
    formattedLyricsAr,
    lyricsPreservedVerbatim,
    bpm: clampedBpm,
    keyscale: maqam.keyscale,
    vocalLanguage: 'ar',
    audioDurationSec: clampedDuration,
    audioFormat: input.audioFormat === 'wav' ? 'wav' : 'mp3',
    timeSignature: style.defaultTimeSig || prod.defaultTimeSig || '4',
    summaryAr,
    guardrailsApplied: [
      'verbatim_arabic_lyrics_and_tashkeel_preserved',
      'original_licensed_synthetic_voice_only',
      'no_real_artist_imitation_claims',
      'ace_step_1_5_official_parameters_only',
    ],
  };
}

export const ACE_STEP_CATALOG_META = {
  productionTypes: Object.entries(PRODUCTION_TYPE_MAP).map(([id, v]) => ({
    id: id as AceStepProductionType,
    labelAr: v.labelAr,
  })),
  regionalStyles: Object.entries(REGIONAL_STYLE_MAP).map(([id, v]) => ({
    id: id as AceStepRegionalStyle,
    labelAr: v.labelAr,
  })),
  voiceGenders: Object.entries(VOICE_GENDER_MAP).map(([id, v]) => ({
    id: id as AceStepVoiceGender,
    labelAr: v.labelAr,
  })),
  maqams: Object.entries(MAQAM_MAP).map(([id, v]) => ({
    id: id as AceStepMaqam,
    labelAr: v.labelAr,
    keyscale: v.keyscale,
  })),
  energyLevels: Object.entries(ENERGY_MAP).map(([id, v]) => ({
    id: id as AceStepEnergyLevel,
    labelAr: v.labelAr,
  })),
  vocalPowers: Object.entries(VOCAL_POWER_MAP).map(([id, v]) => ({
    id: id as AceStepVocalPower,
    labelAr: v.labelAr,
  })),
  singingStyles: Object.entries(SINGING_STYLE_MAP).map(([id, v]) => ({
    id: id as AceStepSingingStyle,
    labelAr: v.labelAr,
  })),
  arrangements: Object.entries(ARRANGEMENT_MAP).map(([id, v]) => ({
    id: id as AceStepArrangementStyle,
    labelAr: v.labelAr,
  })),
  instruments: Object.keys(INSTRUMENT_EN_MAP),
};
