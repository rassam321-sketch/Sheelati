export interface PronunciationCandidate {
  word: string;
  normalizedKey: string;
  suggestedPhoneticHint: string;
  suggestedNoteAr: string;
  reasonAr: string;
  hasDiacritics: boolean;
  isProperNameLikely: boolean;
}

export interface ArabicTashkeelAnalysis {
  totalArabicWords: number;
  vocalizedWords: number;
  diacriticCoveragePct: number;
  shaddaCount: number;
  lineCount: number;
  longLinesCount: number;
  readinessLevel: 'high' | 'medium' | 'low';
  readinessLabelAr: string;
  summaryAr: string;
  candidates: PronunciationCandidate[];
  warningsAr: string[];
  suggestedTashkeelLyrics: string;
  tashkeelChangedWordsCount: number;
}

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u0652\u0670]/;
const ARABIC_DIACRITICS_GLOBAL = /[\u064B-\u0652\u0670]/g;
const ARABIC_WORD_REGEX = /[\u0621-\u064A\u064B-\u0652\u0670]+/g;

export function stripArabicDiacritics(input: string): string {
  return input.replace(ARABIC_DIACRITICS_GLOBAL, '');
}

interface KnownPronunciationEntry {
  key: string;
  vocalizedAr: string;
  phoneticHint: string;
  noteAr: string;
  reasonAr: string;
  isProperName?: boolean;
}

const KNOWN_SAUDI_GULF_LEXICON: KnownPronunciationEntry[] = [
  {
    key: 'سطام',
    vocalizedAr: 'سَطَّام',
    phoneticHint: 'Saṭ-ṭaam (strong doubled emphatic ط with Shadda + long AA)',
    noteAr: 'طاء مشددة مفخمة مع مد ألف واضح',
    reasonAr: 'اسم عَلَم شائع يتطلب تشديد الطاء ومد الألف بوضوح',
    isProperName: true,
  },
  {
    key: 'مستور',
    vocalizedAr: 'مَسْتُور',
    phoneticHint: 'Mas-toor (clear open Ma + crisp S + long OO)',
    noteAr: 'فتح الميم وسكون السين ومد الواو',
    reasonAr: 'اسم عَلَم يُفضّل ضبط نطقه بوضوح في الغناء',
    isProperName: true,
  },
  {
    key: 'العرضة',
    vocalizedAr: 'العَرْضَة',
    phoneticHint: 'Al-‘Ar-ḍah (authentic emphatic ḍad)',
    noteAr: 'تفخيم الضاد مع سكون الراء',
    reasonAr: 'مصطلح تراثي سعودي أصيل',
  },
  {
    key: 'العرضه',
    vocalizedAr: 'العَرْضَة',
    phoneticHint: 'Al-‘Ar-ḍah (authentic emphatic ḍad)',
    noteAr: 'تفخيم الضاد مع سكون الراء',
    reasonAr: 'مصطلح تراثي سعودي أصيل',
  },
  {
    key: 'شيلة',
    vocalizedAr: 'شِيلَة',
    phoneticHint: 'Shee-lah (long EE vowel)',
    noteAr: 'كسر الشين ومد الياء',
    reasonAr: 'مصطلح غنائي سعودي',
  },
  {
    key: 'الزير',
    vocalizedAr: 'الزِّير',
    phoneticHint: 'Az-zeer (doubled Z + long EE)',
    noteAr: 'تشديد الزاي مع مد الياء',
    reasonAr: 'آلة إيقاع جنوبية تراثية',
  },
  {
    key: 'عسير',
    vocalizedAr: 'عَسِير',
    phoneticHint: '‘A-seer (clear Arabic ‘Ayn + long EE)',
    noteAr: 'فتح العين ومد الياء بوضوح',
    reasonAr: 'اسم منطقة سعودية',
    isProperName: true,
  },
  {
    key: 'نجد',
    vocalizedAr: 'نَجْد',
    phoneticHint: 'Najd (crisp Naj-d)',
    noteAr: 'فتح النون وسكون الجيم',
    reasonAr: 'اسم منطقة سعودية',
    isProperName: true,
  },
  {
    key: 'قحطان',
    vocalizedAr: 'قَحْطَان',
    phoneticHint: 'Qaḥ-ṭaan (deep Qaf + emphatic ṭa + long AA)',
    noteAr: 'تفخيم القاف والطاء ومد الألف',
    reasonAr: 'اسم قبيلة يتطلب نطقاً أصيلاً',
    isProperName: true,
  },
  {
    key: 'عتيبة',
    vocalizedAr: 'عُتَيْبَة',
    phoneticHint: '‘U-tay-bah (clear ‘Ayn + crisp tay)',
    noteAr: 'ضم العين وفتح التاء',
    reasonAr: 'اسم قبيلة يتطلب نطقاً دقيقاً',
    isProperName: true,
  },
  {
    key: 'الطنايا',
    vocalizedAr: 'الطَّنَايَا',
    phoneticHint: 'Aṭ-ṭa-naa-yaa (doubled emphatic ṭa)',
    noteAr: 'تشديد الطاء المفخمة',
    reasonAr: 'مفردة تراثية حماسية',
  },
  {
    key: 'النشاما',
    vocalizedAr: 'النَّشَامَى',
    phoneticHint: 'An-na-shaa-maa (clear Khaleeji pronunciation)',
    noteAr: 'تشديد النون ومد الشين',
    reasonAr: 'مفردة خليجية شائعة في الشيلات',
  },
  {
    key: 'النشامى',
    vocalizedAr: 'النَّشَامَى',
    phoneticHint: 'An-na-shaa-maa (clear Khaleeji pronunciation)',
    noteAr: 'تشديد النون ومد الشين',
    reasonAr: 'مفردة خليجية شائعة في الشيلات',
  },
  {
    key: 'الوفا',
    vocalizedAr: 'الوَفَا',
    phoneticHint: 'Al-wa-faa',
    noteAr: 'فتح الواو والفاء',
    reasonAr: 'مفردة نبطية شائعة',
  },
  {
    key: 'مرحبا',
    vocalizedAr: 'مَرْحَباً',
    phoneticHint: 'Mar-ḥa-ba (crisp Arabic ḥa)',
    noteAr: 'نطق الحاء بوضوح',
    reasonAr: 'ترحيب خليجي أصيل',
  },
  {
    key: 'فهد',
    vocalizedAr: 'فَهْد',
    phoneticHint: 'Fa-had / Fahd (clear H consonant)',
    noteAr: 'وضوح الهاء الساكنة',
    reasonAr: 'اسم عَلَم خليجي',
    isProperName: true,
  },
  {
    key: 'سلمان',
    vocalizedAr: 'سَلْمَان',
    phoneticHint: 'Sal-maan (clear Sal + long AA)',
    noteAr: 'فتح السين ومد الميم',
    reasonAr: 'اسم عَلَم',
    isProperName: true,
  },
  {
    key: 'محمد',
    vocalizedAr: 'مُحَمَّد',
    phoneticHint: 'Mu-ḥam-mad (doubled M with Shadda)',
    noteAr: 'تشديد الميم الوسطى',
    reasonAr: 'اسم عَلَم',
    isProperName: true,
  },
  {
    key: 'عبدالله',
    vocalizedAr: 'عَبْدُالله',
    phoneticHint: '‘Ab-dul-laah (clear ‘Ayn + heavy Allah)',
    noteAr: 'وضوح العين وتفخيم لفظ الجلالة',
    reasonAr: 'اسم عَلَم',
    isProperName: true,
  },
  {
    key: 'سلطان',
    vocalizedAr: 'سُلْطَان',
    phoneticHint: 'Sul-ṭaan (emphatic ṭa + long AA)',
    noteAr: 'ضم السين وتفخيم الطاء',
    reasonAr: 'اسم عَلَم',
    isProperName: true,
  },
  {
    key: 'فيصل',
    vocalizedAr: 'فَيْصَل',
    phoneticHint: 'Fay-ṣal (emphatic ṣad)',
    noteAr: 'تفخيم الصاد بوضوح',
    reasonAr: 'اسم عَلَم',
    isProperName: true,
  },
  {
    key: 'تركي',
    vocalizedAr: 'تُرْكِي',
    phoneticHint: 'Tur-kee (clear rolled R + long EE)',
    noteAr: 'ضم التاء وسكون الراء',
    reasonAr: 'اسم عَلَم',
    isProperName: true,
  },
  {
    key: 'خالد',
    vocalizedAr: 'خَالِد',
    phoneticHint: 'Khaa-lid (crisp Kh + long AA)',
    noteAr: 'تفخيم الخاء ومد الألف',
    reasonAr: 'اسم عَلَم',
    isProperName: true,
  },
  {
    key: 'نايف',
    vocalizedAr: 'نَايِف',
    phoneticHint: 'Naa-yif (long AA + clear yif)',
    noteAr: 'مد النون وكسر الياء',
    reasonAr: 'اسم عَلَم',
    isProperName: true,
  },
  {
    key: 'نورة',
    vocalizedAr: 'نُورَة',
    phoneticHint: 'Noo-rah (long OO + soft ah)',
    noteAr: 'مد الواو بوضوح',
    reasonAr: 'اسم عَلَم شائع في الزفات',
    isProperName: true,
  },
  {
    key: 'سارة',
    vocalizedAr: 'سَارَة',
    phoneticHint: 'Saa-rah (long AA + soft ah)',
    noteAr: 'مد الألف بوضوح',
    reasonAr: 'اسم عَلَم شائع في الزفات',
    isProperName: true,
  },
];

const KNOWN_LEXICON_MAP = new Map<string, KnownPronunciationEntry>(
  KNOWN_SAUDI_GULF_LEXICON.map((entry) => [entry.key, entry])
);

const NAME_TRIGGER_WORDS = new Set([
  'بن',
  'بنت',
  'آل',
  'ال',
  'أبو',
  'ابو',
  'أم',
  'ام',
  'الشيخ',
  'الأمير',
  'الامير',
  'العريس',
  'العروس',
  'يا',
]);

const ARABIC_TO_LATIN_ROUGH: Record<string, string> = {
  أ: 'a',
  إ: 'i',
  آ: 'aa',
  ا: 'aa',
  ب: 'b',
  ت: 't',
  ث: 'th',
  ج: 'j',
  ح: 'ḥ',
  خ: 'kh',
  د: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sh',
  ص: 'ṣ',
  ض: 'ḍ',
  ط: 'ṭ',
  ظ: 'ẓ',
  ع: '‘a',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  ة: 'ah',
  و: 'oo',
  ي: 'ee',
  ى: 'aa',
  ئ: 'i',
  ؤ: 'u',
  ء: "'",
};

export function approximatePhoneticHint(arabicWord: string): string {
  const clean = stripArabicDiacritics(arabicWord).trim();
  const known = KNOWN_LEXICON_MAP.get(clean);
  if (known) return known.phoneticHint;

  let out = '';
  for (let i = 0; i < arabicWord.length; i += 1) {
    const ch = arabicWord[i];
    const next = arabicWord[i + 1];
    if (ch === '\u0651') {
      // Shadda doubles previous consonant representation
      continue;
    }
    if (ch === '\u064E') {
      out += 'a';
      continue;
    }
    if (ch === '\u064F') {
      out += 'u';
      continue;
    }
    if (ch === '\u0650') {
      out += 'i';
      continue;
    }
    if (ch === '\u0652') {
      continue;
    }
    const mapped = ARABIC_TO_LATIN_ROUGH[ch];
    if (mapped) {
      out += next === '\u0651' ? `${mapped}-${mapped}` : mapped;
    }
  }
  const formatted = out.replace(/--+/g, '-').trim();
  if (!formatted) return `${arabicWord} (clear Gulf Arabic pronunciation)`;
  return `${formatted.charAt(0).toUpperCase()}${formatted.slice(1)} (clear Gulf Arabic articulation)`;
}

/**
 * Pure deterministic, zero-cost ($0) Arabic Tashkeel & Pronunciation Readiness Analyzer.
 * Never mutates user lyrics automatically; produces metrics, candidate proper names / Gulf terms,
 * phrasing warnings, and an optional safe Tashkeel preview.
 */
export function analyzeArabicLyricsForLyria(
  lyricsInput: string,
  titleInput?: string
): ArabicTashkeelAnalysis {
  const rawLyrics = (lyricsInput || '').trim();
  const combinedForScan = `${titleInput || ''}\n${rawLyrics}`.trim();

  const words = rawLyrics.match(ARABIC_WORD_REGEX) || [];
  const totalArabicWords = words.length;
  const vocalizedWords = words.filter((w) => ARABIC_DIACRITICS_REGEX.test(w)).length;
  const diacriticCoveragePct =
    totalArabicWords > 0 ? Math.round((vocalizedWords / totalArabicWords) * 100) : 0;
  const shaddaCount = (rawLyrics.match(/\u0651/g) || []).length;

  const nonEmptyLines = rawLyrics
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\[.*\]$/.test(l));
  const lineCount = nonEmptyLines.length;
  const longLinesCount = nonEmptyLines.filter((l) => (l.match(ARABIC_WORD_REGEX) || []).length > 12).length;

  const candidateMap = new Map<string, PronunciationCandidate>();
  const scanTokens = combinedForScan.match(ARABIC_WORD_REGEX) || [];

  for (let i = 0; i < scanTokens.length; i += 1) {
    const token = scanTokens[i];
    const normalized = stripArabicDiacritics(token);
    if (normalized.length < 3) continue;

    const known = KNOWN_LEXICON_MAP.get(normalized);
    if (known && !candidateMap.has(normalized)) {
      candidateMap.set(normalized, {
        word: ARABIC_DIACRITICS_REGEX.test(token) ? token : known.vocalizedAr,
        normalizedKey: normalized,
        suggestedPhoneticHint: known.phoneticHint,
        suggestedNoteAr: known.noteAr,
        reasonAr: known.reasonAr,
        hasDiacritics: ARABIC_DIACRITICS_REGEX.test(token),
        isProperNameLikely: Boolean(known.isProperName),
      });
      continue;
    }

    const prevNorm = i > 0 ? stripArabicDiacritics(scanTokens[i - 1]) : '';
    const isAfterNameTrigger = NAME_TRIGGER_WORDS.has(prevNorm) && !NAME_TRIGGER_WORDS.has(normalized);
    if (isAfterNameTrigger && !candidateMap.has(normalized) && normalized.length >= 3) {
      candidateMap.set(normalized, {
        word: token,
        normalizedKey: normalized,
        suggestedPhoneticHint: approximatePhoneticHint(token),
        suggestedNoteAr: `ضبط نطق «${token}» بوضوح في الغناء`,
        reasonAr: `اسم أو لقب ظاهر بعد «${scanTokens[i - 1]}»`,
        hasDiacritics: ARABIC_DIACRITICS_REGEX.test(token),
        isProperNameLikely: true,
      });
    }
  }

  // Sort proper names first, then unvocalized high-impact terms (cap at 8 suggestions for a crisp UI)
  const candidates = Array.from(candidateMap.values())
    .sort((a, b) => {
      if (a.isProperNameLikely !== b.isProperNameLikely) return a.isProperNameLikely ? -1 : 1;
      if (a.hasDiacritics !== b.hasDiacritics) return a.hasDiacritics ? 1 : -1;
      return 0;
    })
    .slice(0, 8);

  // Build safe optional Tashkeel preview strictly for known high-confidence unvocalized Gulf/name words
  let tashkeelChangedWordsCount = 0;
  const suggestedTashkeelLyrics = rawLyrics.replace(ARABIC_WORD_REGEX, (match) => {
    if (ARABIC_DIACRITICS_REGEX.test(match)) return match;
    const known = KNOWN_LEXICON_MAP.get(match);
    if (known && known.vocalizedAr !== match) {
      tashkeelChangedWordsCount += 1;
      return known.vocalizedAr;
    }
    return match;
  });

  const warningsAr: string[] = [];
  if (totalArabicWords > 0 && diacriticCoveragePct < 15) {
    warningsAr.push(
      'معظم الكلمات بدون حركات تشكيل — إضافة قواعد النطق للأسماء والمفردات المهمة تحسّن دقة الغناء العربي في Google Lyria 4 بشكل ملحوظ.'
    );
  }
  const unvocalizedNames = candidates.filter((c) => c.isProperNameLikely && !c.hasDiacritics);
  if (unvocalizedNames.length > 0) {
    warningsAr.push(
      `تم رصد أسماء غير مشكّلة (${unvocalizedNames
        .slice(0, 3)
        .map((c) => c.word)
        .join('، ')}) — أضف لها قاعدة نطق أو اضبط تشكيلها قبل التوليد.`
    );
  }
  if (longLinesCount > 0) {
    warningsAr.push(
      `يوجد ${longLinesCount} سطر طويل (أكثر من ١٢ كلمة) — تقسيم الأبيات الطويلة إلى شطرين يساعد المغني على تنفّس وإيقاع أوضح.`
    );
  }

  let readinessLevel: 'high' | 'medium' | 'low' = 'low';
  let readinessLabelAr = 'كلمات بدون تشكيل — يُنصح بقواعد النطق';
  if (diacriticCoveragePct >= 45 || (diacriticCoveragePct >= 25 && unvocalizedNames.length === 0)) {
    readinessLevel = 'high';
    readinessLabelAr = 'جاهزية نطق وتشكيل عالية';
  } else if (diacriticCoveragePct >= 15 || shaddaCount >= 2 || unvocalizedNames.length === 0) {
    readinessLevel = 'medium';
    readinessLabelAr = 'تشكيل جزئي — راجع الأسماء المهمة';
  }

  const summaryAr =
    totalArabicWords === 0
      ? 'أضف الكلمات المعتمدة أولاً لفحص التشكيل ومخارج النطق.'
      : `تغطية التشكيل ${diacriticCoveragePct}% (${vocalizedWords} من ${totalArabicWords} كلمة) · ${lineCount} سطر · ${candidates.length} مصطلح/اسم مرشح لقواعد النطق.`;

  return {
    totalArabicWords,
    vocalizedWords,
    diacriticCoveragePct,
    shaddaCount,
    lineCount,
    longLinesCount,
    readinessLevel,
    readinessLabelAr,
    summaryAr,
    candidates,
    warningsAr,
    suggestedTashkeelLyrics,
    tashkeelChangedWordsCount,
  };
}
