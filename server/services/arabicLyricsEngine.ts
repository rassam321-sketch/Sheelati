import {
  createStructuredJsonInteraction,
  isGeminiTextConfigured,
} from './geminiTextClient';

export interface StructuredLyricSection {
  id: string;
  type: 'verse' | 'chorus' | 'response' | 'bridge';
  labelAr: string;
  labelEn: string;
  lines: string[];
  isRepeated: boolean;
  estimatedSyllables: number;
}

export interface PronunciationAmbiguity {
  word: string;
  lineNumber: number;
  reasonAr: string;
  reasonEn: string;
  suggestedDiacritic: string;
}

export interface StructuredShaylaLyrics {
  originalLyrics: string;
  preservesOriginalText: true;
  detectedDialectAr: string;
  detectedDialectEn: string;
  dialectFeaturesAr: string[];
  estimatedMeterAr: string;
  rhymePatternAr: string;
  lineCount: number;
  wordCount: number;
  avgSyllablesPerLine: number;
  sections: StructuredLyricSection[];
  repeatedLines: string[];
  pronunciationAmbiguities: PronunciationAmbiguity[];
  suggestedTashkeelLyrics: string;
  cadenceNotesAr: string;
  cadenceNotesEn: string;
  analysisSource: 'gemini' | 'deterministic_fallback';
}

export interface VocalSynthesisSegment {
  sectionType: 'verse' | 'chorus' | 'response' | 'bridge';
  text: string;
}

export interface FullLyricsVocalPlan {
  segments: VocalSynthesisSegment[];
  cleanFullText: string;
  totalCharsPreserved: number;
  wasTruncated: false;
  strippedLabelsCount: number;
}

// Shared Gemini client availability is managed by geminiTextClient.ts

/**
 * Strips Arabic diacritics/Tashkeel & Tatweel for structural label matching ONLY
 * (never alters the actual Arabic poetry words returned to the caller).
 */
export function stripArabicDiacriticsForMatching(text: string): string {
  return text.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
}

const ARABIC_STRUCTURAL_LABELS = [
  'المطلع',
  'مطلع',
  'اللازمة',
  'لازمة',
  'اللازمه',
  'لازمه',
  'المقطع الأول',
  'المقطع الاول',
  'المقطع الثاني',
  'المقطع الثالث',
  'المقطع الرابع',
  'المقطع الخامس',
  'المقطع السادس',
  'المقطع',
  'مقطع أول',
  'مقطع اول',
  'مقطع ثاني',
  'مقطع ثالث',
  'مقطع رابع',
  'مقطع',
  'الكوبليه',
  'كوبليه',
  'الأبيات',
  'الابيات',
  'بيت أول',
  'بيت ثاني',
  'بيت ثالث',
  'بيت',
  'الترديد',
  'ترديد',
  'الرد الجماعي',
  'رد جماعي',
  'الردود الجماعية',
  'ردود جماعية',
  'الردود',
  'ردود',
  'الرد',
  'رد',
  'الكورال',
  'كورال',
  'جماعي',
  'المجموعة',
  'مجموعة',
  'جسر',
  'الجسر',
  'الختام',
  'خاتمة',
  'الخاتمة',
  'النهاية',
  'مقدمة',
  'المقدمة',
  'وقفة',
  'شيلة',
];

const ENGLISH_STRUCTURAL_LABELS = [
  'verse',
  'chorus',
  'refrain',
  'response',
  'group response',
  'group chorus',
  'bridge',
  'intro',
  'outro',
  'hook',
  'pre-chorus',
  'solo',
  'choir',
];

const ARABIC_ORDINAL_SUFFIX = '(?:\\s*(?:[0-9٠-٩]+|الاول|الأول|الثاني|الثالث|الرابع|الخامس|السادس))?';
const ARABIC_LABEL_PATTERN = new RegExp(
  `^(?:${ARABIC_STRUCTURAL_LABELS.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})${ARABIC_ORDINAL_SUFFIX}`
);
const ENGLISH_LABEL_PATTERN = new RegExp(
  `^(?:${ENGLISH_STRUCTURAL_LABELS.join('|')})(?:\\s*#?\\s*[0-9]+)?`,
  'i'
);

interface ParsedLyricLine {
  sectionHint: StructuredLyricSection['type'] | null;
  cleanText: string;
  labelStripped: boolean;
}

function classifyHintFromBareLabel(bareLabel: string): StructuredLyricSection['type'] {
  const lower = bareLabel.toLowerCase();
  if (/^(رد|الرد|ردود|الردود|ترديد|الترديد|جماعي|المجموعة|مجموعة|response|group|choir)/.test(lower)) {
    return 'response';
  }
  if (/^(لازمة|اللازمة|لازمه|اللازمه|كورال|الكورال|chorus|refrain|hook)/.test(lower)) {
    return 'chorus';
  }
  if (/^(جسر|الجسر|bridge|خاتمة|الخاتمة|الختام|outro|مقدمة|المقدمة|intro)/.test(lower)) {
    return 'bridge';
  }
  return 'verse';
}

/**
 * Inspects a single line (even if heavily diacritized like "لَازِمَةْ:" or "[المَطْلَعْ]")
 * and strips structural labels WITHOUT altering any actual poetic words.
 */
function parseAndStripStructuralLine(rawLine: string): ParsedLyricLine {
  let working = rawLine.trim();
  if (!working) {
    return { sectionHint: null, cleanText: '', labelStripped: false };
  }

  let sectionHint: StructuredLyricSection['type'] | null = null;
  let labelStripped = false;

  // 1. Strip bracketed/parenthesized structural tags: [المطلع], (لازمة), 【رد】, [Chorus 1]
  const bracketRegex = /^\s*[\[\(\{«【]\s*([^\]\)\}»】]{1,40})\s*[\]\)\}»】]\s*[:：\-–—]?\s*/;
  while (bracketRegex.test(working)) {
    const match = working.match(bracketRegex);
    if (!match) break;
    const innerBare = stripArabicDiacriticsForMatching(match[1]).trim();
    if (ARABIC_LABEL_PATTERN.test(innerBare) || ENGLISH_LABEL_PATTERN.test(innerBare)) {
      sectionHint = sectionHint || classifyHintFromBareLabel(innerBare);
      working = working.slice(match[0].length).trim();
      labelStripped = true;
    } else {
      break;
    }
  }

  // Also strip inline bracketed stage tags like "[رد]" or "[Chorus]" mid-line
  working = working.replace(/\[([^\]]{1,36})\]/g, (full, inner) => {
    const bare = stripArabicDiacriticsForMatching(String(inner)).trim();
    if (ARABIC_LABEL_PATTERN.test(bare) || ENGLISH_LABEL_PATTERN.test(bare)) {
      sectionHint = sectionHint || classifyHintFromBareLabel(bare);
      labelStripped = true;
      return '';
    }
    return full;
  }).trim();

  if (!working) {
    return { sectionHint, cleanText: '', labelStripped };
  }

  // 2. Match diacritized or plain unbracketed prefix before a delimiter (: ： - – —) OR whole-line header
  // Map each character index in the stripped string back to the original string so diacritics on remaining lyrics stay intact!
  const charIndexMap: number[] = [];
  let bareWorking = '';
  for (let i = 0; i < working.length; i++) {
    const ch = working[i];
    if (!/[\u064B-\u065F\u0670\u0640]/.test(ch)) {
      bareWorking += ch;
      charIndexMap.push(i);
    }
  }

  const delimiterMatch = bareWorking.match(/^([^:：\-–—]{1,36})\s*[:：\-–—]\s*/);
  if (delimiterMatch) {
    const candidateLabel = delimiterMatch[1].trim();
    if (ARABIC_LABEL_PATTERN.test(candidateLabel) || ENGLISH_LABEL_PATTERN.test(candidateLabel)) {
      // Confirm exact match of the whole candidate label (not an actual lyric word that happens to start with "رد"!)
      const arFull = new RegExp(
        `^(?:${ARABIC_STRUCTURAL_LABELS.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})${ARABIC_ORDINAL_SUFFIX}$`
      );
      const enFull = new RegExp(
        `^(?:${ENGLISH_STRUCTURAL_LABELS.join('|')})(?:\\s*#?\\s*[0-9]+)?$`,
        'i'
      );
      if (arFull.test(candidateLabel) || enFull.test(candidateLabel)) {
        sectionHint = sectionHint || classifyHintFromBareLabel(candidateLabel);
        const bareEndIdx = delimiterMatch[0].length;
        const origCutIdx =
          bareEndIdx < charIndexMap.length ? charIndexMap[bareEndIdx] : working.length;
        working = working.slice(origCutIdx).trim();
        labelStripped = true;
      }
    }
  } else {
    // Check if the ENTIRE line is a standalone header like "لَازِمَةْ" or "المقطع الأول" or "Chorus"
    const trimmedBare = bareWorking.trim();
    const arFull = new RegExp(
      `^(?:${ARABIC_STRUCTURAL_LABELS.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})${ARABIC_ORDINAL_SUFFIX}$`
    );
    const enFull = new RegExp(
      `^(?:${ENGLISH_STRUCTURAL_LABELS.join('|')})(?:\\s*#?\\s*[0-9]+)?$`,
      'i'
    );
    if (arFull.test(trimmedBare) || enFull.test(trimmedBare)) {
      sectionHint = sectionHint || classifyHintFromBareLabel(trimmedBare);
      working = '';
      labelStripped = true;
    }
  }

  return { sectionHint, cleanText: working, labelStripped };
}

/**
 * Priority 4: Strips ALL structural labels (bracketed, unbracketed, and diacritized like "لَازِمَةْ:")
 * so structural labels are NEVER spoken aloud, while keeping 100% of genuine poem words intact.
 */
export function stripStructuralLabelsFromArabicLyrics(rawLyrics: string): {
  cleanedLyrics: string;
  lines: Array<{ text: string; sectionType: StructuredLyricSection['type'] }>;
  strippedLabelsCount: number;
} {
  const rawLines = rawLyrics.replace(/\r\n/g, '\n').split('\n');
  let currentType: StructuredLyricSection['type'] = 'verse';
  let strippedLabelsCount = 0;
  const lines: Array<{ text: string; sectionType: StructuredLyricSection['type'] }> = [];

  for (const raw of rawLines) {
    const parsed = parseAndStripStructuralLine(raw);
    if (parsed.labelStripped) {
      strippedLabelsCount++;
    }
    if (parsed.sectionHint) {
      currentType = parsed.sectionHint;
    }
    if (parsed.cleanText) {
      lines.push({ text: parsed.cleanText, sectionType: currentType });
    }
  }

  return {
    cleanedLyrics: lines.map((l) => l.text).join('\n'),
    lines,
    strippedLabelsCount,
  };
}

/**
 * Priority 4: Segments the COMPLETE user lyrics into natural poetic chunks for vocal synthesis
 * WITHOUT ever truncating at 380 characters!
 */
export function segmentLyricsForFullVocalSynthesis(
  rawOrStructuredLyrics: string,
  maxChunkChars = 460
): FullLyricsVocalPlan {
  const { lines, cleanedLyrics, strippedLabelsCount } =
    stripStructuralLabelsFromArabicLyrics(rawOrStructuredLyrics);

  if (lines.length === 0) {
    return {
      segments: [],
      cleanFullText: '',
      totalCharsPreserved: 0,
      wasTruncated: false,
      strippedLabelsCount,
    };
  }

  const segments: VocalSynthesisSegment[] = [];
  let bufLines: string[] = [];
  let bufType: StructuredLyricSection['type'] = lines[0].sectionType;
  let bufLen = 0;

  const flush = () => {
    if (bufLines.length === 0) return;
    segments.push({
      sectionType: bufType,
      text: bufLines.join('،\n'),
    });
    bufLines = [];
    bufLen = 0;
  };

  for (const item of lines) {
    const nextLen = bufLen + (bufLines.length > 0 ? 2 : 0) + item.text.length;
    if (bufLines.length > 0 && (item.sectionType !== bufType || nextLen > maxChunkChars)) {
      flush();
    }
    bufType = item.sectionType;
    bufLines.push(item.text);
    bufLen += (bufLines.length > 1 ? 2 : 0) + item.text.length;
  }
  flush();

  return {
    segments,
    cleanFullText: cleanedLyrics,
    totalCharsPreserved: cleanedLyrics.length,
    wasTruncated: false,
    strippedLabelsCount,
  };
}

function estimateArabicSyllables(line: string): number {
  const cleaned = line.replace(/[^\u0600-\u06FF\s]/g, '').trim();
  if (!cleaned) return 0;
  const letters = cleaned.replace(/[\u064B-\u065F\u0670\s]/g, '');
  const longVowels = (letters.match(/[اويى]/g) || []).length;
  return Math.max(4, Math.round(letters.length * 0.52 + longVowels * 0.18));
}

function buildDeterministicStructure(rawLyrics: string, dialectHint?: string): StructuredShaylaLyrics {
  const normalized = rawLyrics.replace(/\r\n/g, '\n').trim();
  const stripped = stripStructuralLabelsFromArabicLyrics(normalized);
  const poemLines = stripped.lines;

  const lineFreq = new Map<string, number>();
  for (const item of poemLines) {
    const key = stripArabicDiacriticsForMatching(item.text).replace(/\s+/g, ' ').trim();
    lineFreq.set(key, (lineFreq.get(key) || 0) + 1);
  }
  const repeatedLines = Array.from(lineFreq.entries())
    .filter(([, count]) => count > 1)
    .map(([text]) => text);

  const sections: StructuredLyricSection[] = [];
  let verseIdx = 1;
  let currentLines: string[] = [];
  let currentType: StructuredLyricSection['type'] = 'verse';

  const flushSection = () => {
    if (currentLines.length === 0) return;
    const joinedKey = stripArabicDiacriticsForMatching(currentLines[0]).replace(/\s+/g, ' ').trim();
    const isRep = (lineFreq.get(joinedKey) || 0) > 1;
    const isChorus = currentType === 'chorus' || isRep;
    const isResp = currentType === 'response';
    const isBridge = currentType === 'bridge';
    sections.push({
      id: `sec_${sections.length + 1}`,
      type: isResp ? 'response' : isChorus ? 'chorus' : isBridge ? 'bridge' : 'verse',
      labelAr: isResp
        ? 'رد جماعي'
        : isChorus
        ? 'لازمة متكررة'
        : isBridge
        ? 'جسر / خاتمة'
        : `المقطع ${verseIdx++}`,
      labelEn: isResp
        ? 'Group Response'
        : isChorus
        ? 'Chorus / Refrain'
        : isBridge
        ? 'Bridge / Outro'
        : `Verse ${verseIdx - 1}`,
      lines: [...currentLines],
      isRepeated: isRep,
      estimatedSyllables: Math.round(
        currentLines.reduce((acc, l) => acc + estimateArabicSyllables(l), 0) / currentLines.length
      ),
    });
    currentLines = [];
  };

  for (const item of poemLines) {
    if (item.sectionType !== currentType && currentLines.length > 0) {
      flushSection();
    }
    currentType = item.sectionType;
    currentLines.push(item.text);
    if (currentLines.length >= 2 && currentType === 'verse') {
      flushSection();
    }
  }
  flushSection();

  const homographDict: Record<string, { suggested: string; reasonAr: string; reasonEn: string }> = {
    علم: { suggested: 'عَلَم / عِلْم', reasonAr: 'تحتمل النطق (عَلَم: راية) أو (عِلْم: معرفة) حسب السياق', reasonEn: 'Ambiguous without vowels: flag vs knowledge' },
    عز: { suggested: 'عِزّ', reasonAr: 'يفضل تشديد الزاي وكسر العين لإبراز الفخامة النجدية', reasonEn: 'Add kasra & shadda for crisp Gulf pronunciation' },
    حب: { suggested: 'حُبّ', reasonAr: 'تحتمل (حُبّ) أو (حَبّ) بدون تشكيل', reasonEn: 'Ambiguous between love and grain without diacritics' },
    شعر: { suggested: 'شِعْر', reasonAr: 'تحتمل (شِعْر: قصيدة) أو (شَعَر: أحسّ)', reasonEn: 'Ambiguous between poetry and felt' },
    دم: { suggested: 'دَم', reasonAr: 'يُفضّل ضبط الفتحة على الدال للوضوح الصوتي', reasonEn: 'Short vowel clarifies vocal articulation' },
    ملك: { suggested: 'مَلِك / مُلْك', reasonAr: 'تحتمل (مَلِك) أو (مُلْك) حسب المعنى', reasonEn: 'Ambiguous between king and kingdom' },
    ورد: { suggested: 'وَرْد', reasonAr: 'تحتمل (وَرْد: زهور) أو (وَرَد: حضر)', reasonEn: 'Ambiguous between roses and arrived' },
    دار: { suggested: 'دَار', reasonAr: 'ضبط المد يضمن وضوح القافية النجدية', reasonEn: 'Clarifies elongated Najdi vowel' },
  };

  const ambiguities: PronunciationAmbiguity[] = [];
  poemLines.forEach((item, idx) => {
    const tokens = item.text.split(/\s+/);
    for (const rawTok of tokens) {
      const bare = rawTok.replace(/[^\u0621-\u064A]/g, '');
      const match = homographDict[bare];
      if (match && !ambiguities.some((a) => a.word === bare)) {
        ambiguities.push({
          word: bare,
          lineNumber: idx + 1,
          reasonAr: match.reasonAr,
          reasonEn: match.reasonEn,
          suggestedDiacritic: match.suggested,
        });
      }
    }
  });

  const endings = poemLines
    .map((l) => l.text.replace(/[^\u0621-\u064A]/g, '').slice(-2))
    .filter((e) => e.length >= 1);
  const topEnding = endings[0] || 'غير محدد';

  const nabatiMarkers = /(يا\s*دار|حنا|اللي|عزوة|طولات|سرا|هبة|طيف|النشامى|كفو|شمر|عز)/.test(normalized);
  const detectedDialectAr = dialectHint || (nabatiMarkers ? 'سعودية نبطية / خليجية' : 'عربية خليجية فصيحة');
  const detectedDialectEn = nabatiMarkers ? 'Saudi Nabati / Gulf Arabic' : 'Modern Gulf Arabic';

  const avgSyl =
    poemLines.length > 0
      ? Math.round(poemLines.reduce((acc, l) => acc + estimateArabicSyllables(l.text), 0) / poemLines.length)
      : 0;

  return {
    originalLyrics: normalized,
    preservesOriginalText: true,
    detectedDialectAr,
    detectedDialectEn,
    dialectFeaturesAr: nabatiMarkers
      ? ['مفردات نبطية سعودية أصيلة', 'إيقاع صدور وأعجاز مناسب للشيلات']
      : ['صياغة شعرية عربية متزنة قابلة للأداء الإنشادي'],
    estimatedMeterAr: avgSyl >= 14 ? 'بحر المسحوب / الهجيني الطويل (تقديري)' : 'بحر الهجيني / الشيباني (تقديري)',
    rhymePatternAr: `قافية موحّدة تنتهي بـ («${topEnding}»)`,
    lineCount: poemLines.length,
    wordCount: stripped.cleanedLyrics.split(/\s+/).filter(Boolean).length,
    avgSyllablesPerLine: avgSyl,
    sections,
    repeatedLines,
    pronunciationAmbiguities: ambiguities.slice(0, 8),
    suggestedTashkeelLyrics: stripped.cleanedLyrics || normalized,
    cadenceNotesAr:
      'تم تقسيم الأبيات تلقائياً مع الحفاظ الكامل على النص الأصلي دون اختصار أو حذف أي بيت، وتجريد وسوم المقاطع (لازمة/رد/مطلع) من الأداء الصوتي.',
    cadenceNotesEn:
      'Lines segmented cleanly with 100% verbatim lyrics preserved (zero truncation) and structural labels stripped from vocal output.',
    analysisSource: 'deterministic_fallback',
  };
}

/**
 * Arabic Lyrics Processing Engine:
 * Preserves user-provided poetry verbatim while detecting verses, chorus, response,
 * Saudi/Gulf dialect features, syllabic rhythm, pronunciation ambiguities, and optional Tashkeel.
 */
export async function analyzeAndStructureArabicLyrics(input: {
  lyrics: string;
  dialect?: string;
  category?: string;
}): Promise<StructuredShaylaLyrics> {
  const cleanLyrics = input.lyrics.replace(/\r\n/g, '\n').trim().slice(0, 12000);
  const fallback = buildDeterministicStructure(cleanLyrics, input.dialect);
  if (!isGeminiTextConfigured()) {
    return fallback;
  }

  try {
    const { data: parsed } = await createStructuredJsonInteraction<
      Partial<{
        detectedDialectAr: string;
        detectedDialectEn: string;
        dialectFeaturesAr: string[];
        estimatedMeterAr: string;
        rhymePatternAr: string;
        suggestedTashkeelLyrics: string;
        cadenceNotesAr: string;
        cadenceNotesEn: string;
        sections: Array<{
          type: string;
          labelAr: string;
          labelEn?: string;
          lines: string[];
          isRepeated?: boolean;
        }>;
        pronunciationAmbiguities: PronunciationAmbiguity[];
      }>
    >({
      prompt: `أنت خبير لغوي وشعري متخصص في الشعر النبطي والشيلات السعودية والخليجية وهندسة النطق الصوتي العربي.
حلّل القصيدة التالية بدقة مع الالتزام الصارم بعدم تغيير أو حذف أو اختصار أي كلمة من النص الأصلي في الحقول البنيوية:
- اقترح تشكيلاً اختيارياً دقيقاً في الحقل suggestedTashkeelLyrics فقط لتحسين نطق محرك الصوت العربي دون تبديل الكلمات، مع الحفاظ على سطور الأبيات وعدم إضافة أو تشكيل وسوم مثل (لازمة: / رد: / المطلع:).
- حدّد المقاطع (verse / chorus / response) مع وضع الأبيات الشعرية فقط داخل lines (بدون وسوم مثل لازمة: أو رد:).
- حدّد الكلمات التي قد تُنطق خطأ بدون تشكيل (pronunciationAmbiguities).
- حدّد اللهجة (نجدية / حجازية / جنوبية / خليجية / نبطية) والبحر الشعري التقديري والقافية.

التصنيف: ${input.category || 'شيلة سعودية'}
اللهجة المختارة: ${input.dialect || 'تلقائي'}
القصيدة الأصلية:
${cleanLyrics}`,
      thinkingLevel: 'low',
      timeoutMs: 12_000,
      schema: {
        type: 'object',
        properties: {
          detectedDialectAr: { type: 'string' },
          detectedDialectEn: { type: 'string' },
          dialectFeaturesAr: { type: 'array', items: { type: 'string' } },
          estimatedMeterAr: { type: 'string' },
          rhymePatternAr: { type: 'string' },
          suggestedTashkeelLyrics: { type: 'string' },
          cadenceNotesAr: { type: 'string' },
          cadenceNotesEn: { type: 'string' },
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string' },
                labelAr: { type: 'string' },
                labelEn: { type: 'string' },
                lines: { type: 'array', items: { type: 'string' } },
                isRepeated: { type: 'boolean' },
              },
              required: ['type', 'labelAr', 'lines'],
            },
          },
          pronunciationAmbiguities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                word: { type: 'string' },
                lineNumber: { type: 'number' },
                reasonAr: { type: 'string' },
                reasonEn: { type: 'string' },
                suggestedDiacritic: { type: 'string' },
              },
              required: ['word', 'lineNumber', 'reasonAr', 'suggestedDiacritic'],
            },
          },
        },
        required: [
          'detectedDialectAr',
          'estimatedMeterAr',
          'rhymePatternAr',
          'suggestedTashkeelLyrics',
          'cadenceNotesAr',
        ],
      },
    });
    const normalizedSections: StructuredLyricSection[] =
      Array.isArray(parsed.sections) && parsed.sections.length > 0
        ? parsed.sections
            .slice(0, 24)
            .map((sec, idx) => {
              const validType: StructuredLyricSection['type'] =
                sec.type === 'chorus' || sec.type === 'response' || sec.type === 'bridge'
                  ? sec.type
                  : 'verse';
              const lines = (Array.isArray(sec.lines) ? sec.lines : [])
                .map((l) => parseAndStripStructuralLine(String(l)).cleanText)
                .filter(Boolean);
              return {
                id: `sec_${idx + 1}`,
                type: validType,
                labelAr: sec.labelAr || `المقطع ${idx + 1}`,
                labelEn:
                  sec.labelEn ||
                  (validType === 'chorus'
                    ? 'Chorus'
                    : validType === 'response'
                    ? 'Response'
                    : `Verse ${idx + 1}`),
                lines,
                isRepeated: Boolean(sec.isRepeated),
                estimatedSyllables:
                  lines.length > 0
                    ? Math.round(lines.reduce((acc, l) => acc + estimateArabicSyllables(l), 0) / lines.length)
                    : fallback.avgSyllablesPerLine,
              };
            })
            .filter((s) => s.lines.length > 0)
        : fallback.sections;

    // Strip any stray diacritized structural labels Gemini may have emitted in suggestedTashkeelLyrics
    const cleanedSuggestedTashkeel = parsed.suggestedTashkeelLyrics?.trim()
      ? stripStructuralLabelsFromArabicLyrics(parsed.suggestedTashkeelLyrics).cleanedLyrics
      : fallback.suggestedTashkeelLyrics;

    return {
      ...fallback,
      detectedDialectAr: parsed.detectedDialectAr || fallback.detectedDialectAr,
      detectedDialectEn: parsed.detectedDialectEn || fallback.detectedDialectEn,
      dialectFeaturesAr:
        Array.isArray(parsed.dialectFeaturesAr) && parsed.dialectFeaturesAr.length > 0
          ? parsed.dialectFeaturesAr.slice(0, 6)
          : fallback.dialectFeaturesAr,
      estimatedMeterAr: parsed.estimatedMeterAr || fallback.estimatedMeterAr,
      rhymePatternAr: parsed.rhymePatternAr || fallback.rhymePatternAr,
      sections: normalizedSections.length > 0 ? normalizedSections : fallback.sections,
      pronunciationAmbiguities:
        Array.isArray(parsed.pronunciationAmbiguities) && parsed.pronunciationAmbiguities.length > 0
          ? parsed.pronunciationAmbiguities.slice(0, 10).map((a) => ({
              word: a.word,
              lineNumber: Number(a.lineNumber) || 1,
              reasonAr: a.reasonAr,
              reasonEn: a.reasonEn || 'Review diacritic mark for accurate Arabic vocal pronunciation',
              suggestedDiacritic: a.suggestedDiacritic,
            }))
          : fallback.pronunciationAmbiguities,
      suggestedTashkeelLyrics: cleanedSuggestedTashkeel || fallback.suggestedTashkeelLyrics,
      cadenceNotesAr: parsed.cadenceNotesAr || fallback.cadenceNotesAr,
      cadenceNotesEn: parsed.cadenceNotesEn || fallback.cadenceNotesEn,
      analysisSource: 'gemini',
    };
  } catch {
    return fallback;
  }
}

/**
 * Formats structured Arabic poetry cleanly for each music generation adapter
 * WITHOUT truncating user lyrics (Phase 2.8 Priority 4).
 */
export function formatLyricsForMusicProvider(
  structured: StructuredShaylaLyrics,
  useApprovedTashkeel: boolean,
  providerId: string
): string {
  const baseText = useApprovedTashkeel
    ? structured.suggestedTashkeelLyrics
    : structured.originalLyrics;

  if (providerId === 'google_lyria_3' || providerId === 'elevenlabs_music') {
    if (structured.sections.length > 0 && !useApprovedTashkeel) {
      return structured.sections
        .map((s) => {
          const tag =
            s.type === 'chorus'
              ? '[Chorus]'
              : s.type === 'response'
              ? '[Group Response]'
              : s.type === 'bridge'
              ? '[Bridge]'
              : '[Verse]';
          return `${tag}\n${s.lines.join('\n')}`;
        })
        .join('\n\n');
    }
    return baseText;
  }

  // For hybrid vocal TTS engine: strip ALL structural labels (including diacritized ones)
  // and preserve 100% of the user's poem with zero silent truncation.
  return stripStructuralLabelsFromArabicLyrics(baseText).cleanedLyrics;
}
