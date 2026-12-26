import { PreviewVariant } from '../types/sheelati';

export type StemKey = 'lead' | 'oud' | 'daf' | 'claps' | 'strings' | 'bass';

export type ReverbSpaceType =
  | 'majlis'
  | 'hall'
  | 'plate'
  | 'arena'
  | 'desert_canyon'
  | 'cathedral';

export type EchoMode = 'stereo' | 'ping_pong' | 'slapback' | 'tape_warm';

export type EchoSyncDivision = '1/8' | '3/16' | '1/4' | '3/8';

export interface StemChannelState {
  volume: number; // 0..100
  pan: number; // -100..100
  muted: boolean;
  solo: boolean;
}

export interface StudioRhythmGrid {
  dum: number[]; // 16 steps
  tak: number[]; // 16 steps
  claps: number[]; // 16 steps
  oud: number[]; // 16 steps
}

export type LeadTimbre = 'nay' | 'oud_lead' | 'rababa';
export type VocalPerformanceMode = 'solo' | 'stereo_doubling' | 'double_tracking';
export type GulfChorusMode = 'off' | 'raddat' | 'majlis_choir' | 'ardah_chant';
export type GulfChorusHarmonyInterval = 'unison' | 'third' | 'fifth' | 'octave';

export interface GulfChorusModeMeta {
  id: GulfChorusMode;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  defaultLevel: number;
  defaultSpread: number;
  defaultInterval: GulfChorusHarmonyInterval;
}

export const GULF_CHORUS_MODES: GulfChorusModeMeta[] = [
  {
    id: 'off',
    nameAr: 'منفرد صافي',
    nameEn: 'Solo Only',
    descAr: 'بدون كورال أو رددات خلفية',
    descEn: 'Pure solo vocal & melody',
    defaultLevel: 0,
    defaultSpread: 60,
    defaultInterval: 'unison',
  },
  {
    id: 'raddat',
    nameAr: 'رددات خليجية',
    nameEn: 'Gulf Raddat (Call & Response)',
    descAr: 'ترديد جماعي يجيب على الشطر الثاني بعمق ستيريو',
    descEn: 'Authentic call-and-response backing choir on second hemistich',
    defaultLevel: 64,
    defaultSpread: 82,
    defaultInterval: 'fifth',
  },
  {
    id: 'majlis_choir',
    nameAr: 'كورال المجلس الدافئ',
    nameEn: 'Warm Majlis Choir',
    descAr: 'آهات وهارموني دافئ مضبوط على المقام العربي',
    descEn: 'Lush Maqam-locked warm vocal harmonies underneath the lead',
    defaultLevel: 56,
    defaultSpread: 74,
    defaultInterval: 'third',
  },
  {
    id: 'ardah_chant',
    nameAr: 'أهازيج العرضة الجماعية',
    nameEn: 'Epic Ardah Group Chant',
    descAr: 'حضور جماعي عريض وقوي بالأوكتاف والخامسة للذروة',
    descEn: 'Wide, powerful group chant with octave-fifth lift for climaxes',
    defaultLevel: 76,
    defaultSpread: 92,
    defaultInterval: 'octave',
  },
];

export const GULF_CHORUS_INTERVAL_OPTIONS: Array<{
  id: GulfChorusHarmonyInterval;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'unison', labelAr: 'انسجام موحّد (Unison)', labelEn: 'Unison Choir' },
  { id: 'third', labelAr: 'ثالثة مقامية دافئة', labelEn: 'Maqam 3rd' },
  { id: 'fifth', labelAr: 'خامسة خليجية (قرار)', labelEn: 'Gulf 5th' },
  { id: 'octave', labelAr: 'أوكتاف فخم (جواب)', labelEn: 'Grand Octave' },
];

export type ShaylaSectionKind = 'intro' | 'verse' | 'chorus' | 'outro';
export type ShaylaTransitionType = 'none' | 'gulf_roll' | 'clap_pickup' | 'dramatic_pause';

export interface ShaylaSectionBlock {
  id: string;
  kind: ShaylaSectionKind;
  nameAr: string;
  nameEn: string;
  bars: number; // 1..4 bars (each bar = 16 sixteenth-note steps)
  energy: number; // 35..125 (%)
  activeStems: Record<StemKey, boolean>;
  transitionOut: ShaylaTransitionType;
  hemistichPause: boolean; // brief poetic breath drop at hemistich boundary (steps 7 & 15)
  melodyOctaveLift?: boolean;
}

export interface ShaylaArrangementPreset {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  sections: ShaylaSectionBlock[];
}

export const SHAYLA_SECTION_KIND_META: Record<
  ShaylaSectionKind,
  { labelAr: string; labelEn: string; accentHex: string; defaultEnergy: number }
> = {
  intro: { labelAr: 'المطلع', labelEn: 'Intro', accentHex: '#60A5FA', defaultEnergy: 65 },
  verse: { labelAr: 'الأبيات', labelEn: 'Verse', accentHex: '#D4A853', defaultEnergy: 90 },
  chorus: { labelAr: 'اللازمة', labelEn: 'Chorus', accentHex: '#34D399', defaultEnergy: 115 },
  outro: { labelAr: 'الختام', labelEn: 'Outro', accentHex: '#A78BFA', defaultEnergy: 60 },
};

export const SHAYLA_TRANSITION_OPTIONS: Array<{
  id: ShaylaTransitionType;
  labelAr: string;
  labelEn: string;
  shortAr: string;
}> = [
  { id: 'none', labelAr: 'انتقال سلس مباشر', labelEn: 'Smooth Direct', shortAr: 'مباشر' },
  { id: 'gulf_roll', labelAr: 'فاصل دُفّ خليجي (Daf Roll)', labelEn: 'Gulf Daf Roll Fill', shortAr: 'فاصل دُفّ' },
  { id: 'clap_pickup', labelAr: 'نداء صفقة مزدوجة', labelEn: 'Double Clap Pickup', shortAr: 'نداء صفقة' },
  { id: 'dramatic_pause', labelAr: 'وقفة درامية قبل الشطر', labelEn: 'Dramatic Pause Drop', shortAr: 'وقفة درامية' },
];

export const SHAYLA_ARRANGEMENT_PRESETS: ShaylaArrangementPreset[] = [
  {
    id: 'classic_gulf_arc',
    nameAr: 'التسلسل الخليجي الكلاسيكي',
    nameEn: 'Classic Gulf Shayla Arc',
    descAr: 'مطلع هادئ بالعود والناي ← أبيات متزنة ← دخول قوي للدف والصفقة في اللازمة ← ختام ناعم',
    sections: [
      {
        id: 'sec_intro',
        kind: 'intro',
        nameAr: 'المطلع (عود وناي)',
        nameEn: 'Calm Intro',
        bars: 2,
        energy: 68,
        activeStems: { lead: true, oud: true, daf: false, claps: false, strings: true, bass: false },
        transitionOut: 'gulf_roll',
        hemistichPause: true,
      },
      {
        id: 'sec_verse',
        kind: 'verse',
        nameAr: 'الأبيات الأولى',
        nameEn: 'Main Verse',
        bars: 2,
        energy: 92,
        activeStems: { lead: true, oud: true, daf: true, claps: false, strings: true, bass: true },
        transitionOut: 'dramatic_pause',
        hemistichPause: true,
      },
      {
        id: 'sec_chorus',
        kind: 'chorus',
        nameAr: 'اللازمة الحماسية',
        nameEn: 'Full Chorus',
        bars: 3,
        energy: 114,
        activeStems: { lead: true, oud: true, daf: true, claps: true, strings: true, bass: true },
        transitionOut: 'clap_pickup',
        hemistichPause: false,
        melodyOctaveLift: true,
      },
      {
        id: 'sec_outro',
        kind: 'outro',
        nameAr: 'الختام',
        nameEn: 'Graceful Outro',
        bars: 1,
        energy: 62,
        activeStems: { lead: true, oud: true, daf: false, claps: false, strings: true, bass: false },
        transitionOut: 'none',
        hemistichPause: true,
      },
    ],
  },
  {
    id: 'ardah_rising_pride',
    nameAr: 'عرضة فخر تصاعدية',
    nameEn: 'Rising Saudi Ardah',
    descAr: 'مطلع نداء سريع ← دخول طبول العرضة ← ذروة صفقة وحماس ← ختام مهيب',
    sections: [
      {
        id: 'sec_ardah_intro',
        kind: 'intro',
        nameAr: 'نداء العرضة',
        nameEn: 'Ardah Call',
        bars: 1,
        energy: 78,
        activeStems: { lead: true, oud: true, daf: true, claps: false, strings: false, bass: true },
        transitionOut: 'clap_pickup',
        hemistichPause: false,
      },
      {
        id: 'sec_ardah_verse',
        kind: 'verse',
        nameAr: 'أبيات الفخر',
        nameEn: 'Pride Verse',
        bars: 2,
        energy: 98,
        activeStems: { lead: true, oud: true, daf: true, claps: true, strings: false, bass: true },
        transitionOut: 'gulf_roll',
        hemistichPause: true,
      },
      {
        id: 'sec_ardah_chorus',
        kind: 'chorus',
        nameAr: 'ذروة العرضة والصفقة',
        nameEn: 'Ardah Climax',
        bars: 3,
        energy: 120,
        activeStems: { lead: true, oud: true, daf: true, claps: true, strings: true, bass: true },
        transitionOut: 'dramatic_pause',
        hemistichPause: false,
        melodyOctaveLift: true,
      },
      {
        id: 'sec_ardah_outro',
        kind: 'outro',
        nameAr: 'قفلة العرضة',
        nameEn: 'Ardah Cadence',
        bars: 2,
        energy: 82,
        activeStems: { lead: true, oud: true, daf: true, claps: true, strings: false, bass: true },
        transitionOut: 'none',
        hemistichPause: false,
      },
    ],
  },
  {
    id: 'hajeeni_dramatic_soul',
    nameAr: 'هجيني شجي درامي',
    nameEn: 'Soulful Desert Hajeeni',
    descAr: 'مطلع ربابة ووتريات صافية ← أبيات هادئة مع وقفات شعرية ← لازمة دافئة ← تلاشي صحراوي',
    sections: [
      {
        id: 'sec_haj_intro',
        kind: 'intro',
        nameAr: 'مطلع شجي هادئ',
        nameEn: 'Desert Opening',
        bars: 2,
        energy: 60,
        activeStems: { lead: true, oud: true, daf: false, claps: false, strings: true, bass: false },
        transitionOut: 'dramatic_pause',
        hemistichPause: true,
      },
      {
        id: 'sec_haj_verse',
        kind: 'verse',
        nameAr: 'الأبيات النبطية',
        nameEn: 'Poetic Verse',
        bars: 2,
        energy: 84,
        activeStems: { lead: true, oud: true, daf: true, claps: false, strings: true, bass: true },
        transitionOut: 'none',
        hemistichPause: true,
      },
      {
        id: 'sec_haj_chorus',
        kind: 'chorus',
        nameAr: 'اللازمة الشجية',
        nameEn: 'Warm Chorus',
        bars: 2,
        energy: 102,
        activeStems: { lead: true, oud: true, daf: true, claps: true, strings: true, bass: true },
        transitionOut: 'gulf_roll',
        hemistichPause: true,
      },
      {
        id: 'sec_haj_outro',
        kind: 'outro',
        nameAr: 'ختام هادئ',
        nameEn: 'Calm Fade',
        bars: 2,
        energy: 54,
        activeStems: { lead: true, oud: true, daf: false, claps: false, strings: true, bass: false },
        transitionOut: 'none',
        hemistichPause: true,
      },
    ],
  },
  {
    id: 'royal_zaffa_procession',
    nameAr: 'زفة ملكية فخمة',
    nameEn: 'Royal Gulf Zaffa',
    descAr: 'استقبال وتريات وناي ← دخول الدفوف المهيبة ← ذروة الزفة والصفقة ← مسك الختام',
    sections: [
      {
        id: 'sec_zaf_intro',
        kind: 'intro',
        nameAr: 'استقبال ملكي',
        nameEn: 'Royal Entrance',
        bars: 2,
        energy: 72,
        activeStems: { lead: true, oud: false, daf: false, claps: false, strings: true, bass: true },
        transitionOut: 'gulf_roll',
        hemistichPause: false,
      },
      {
        id: 'sec_zaf_verse',
        kind: 'verse',
        nameAr: 'أبيات الترحيب',
        nameEn: 'Welcome Verse',
        bars: 2,
        energy: 95,
        activeStems: { lead: true, oud: true, daf: true, claps: false, strings: true, bass: true },
        transitionOut: 'clap_pickup',
        hemistichPause: true,
      },
      {
        id: 'sec_zaf_chorus',
        kind: 'chorus',
        nameAr: 'ذروة الزفة',
        nameEn: 'Grand Zaffa Chorus',
        bars: 3,
        energy: 116,
        activeStems: { lead: true, oud: true, daf: true, claps: true, strings: true, bass: true },
        transitionOut: 'dramatic_pause',
        hemistichPause: false,
        melodyOctaveLift: true,
      },
      {
        id: 'sec_zaf_outro',
        kind: 'outro',
        nameAr: 'مسك الختام',
        nameEn: 'Regal Outro',
        bars: 1,
        energy: 68,
        activeStems: { lead: true, oud: true, daf: false, claps: false, strings: true, bass: true },
        transitionOut: 'none',
        hemistichPause: false,
      },
    ],
  },
];

export function cloneShaylaSections(sections: ShaylaSectionBlock[]): ShaylaSectionBlock[] {
  return sections.map((s) => ({
    ...s,
    activeStems: { ...s.activeStems },
  }));
}

export function createDefaultShaylaSections(): ShaylaSectionBlock[] {
  return cloneShaylaSections(SHAYLA_ARRANGEMENT_PRESETS[0].sections);
}

export function computeSectionsTotalBars(sections?: ShaylaSectionBlock[]): number {
  if (!sections || sections.length === 0) return 0;
  return sections.reduce((sum, s) => sum + Math.max(1, Math.min(8, Math.round(s.bars || 1))), 0);
}

export function computeSectionsTotalDurationSec(
  sections: ShaylaSectionBlock[] | undefined,
  bpm: number
): number {
  const totalBars = computeSectionsTotalBars(sections);
  if (totalBars <= 0) return 20;
  const safeBpm = Math.max(65, Math.min(155, Number(bpm) || 96));
  const barDurSec = (60 / safeBpm) * 4;
  return Math.max(8, Math.min(45, Math.round(totalBars * barDurSec * 10) / 10));
}

export function resolveSectionAtStep(
  globalStep: number,
  sections?: ShaylaSectionBlock[]
): {
  section: ShaylaSectionBlock;
  sectionIndex: number;
  barInSection: number;
  isLastBarOfSection: boolean;
} | null {
  if (!sections || sections.length === 0) return null;
  const totalBars = computeSectionsTotalBars(sections);
  if (totalBars <= 0) return null;
  const barIndex = Math.floor(Math.max(0, globalStep) / 16) % totalBars;
  let cursor = 0;
  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i];
    const bars = Math.max(1, Math.min(8, Math.round(sec.bars || 1)));
    if (barIndex < cursor + bars) {
      const barInSection = barIndex - cursor;
      return {
        section: sec,
        sectionIndex: i,
        barInSection,
        isLastBarOfSection: barInSection === bars - 1,
      };
    }
    cursor += bars;
  }
  const last = sections[sections.length - 1];
  return {
    section: last,
    sectionIndex: sections.length - 1,
    barInSection: Math.max(0, last.bars - 1),
    isLastBarOfSection: true,
  };
}

export type GulfMelodyCategory =
  | 'najdi'
  | 'enthusiastic'
  | 'emotional'
  | 'wedding'
  | 'gulf_tarab'
  | 'southern_hijazi';

export const GULF_MELODY_CATEGORY_META: Array<{
  id: 'all' | 'favorites' | GulfMelodyCategory;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'all', labelAr: 'الكل', labelEn: 'All' },
  { id: 'favorites', labelAr: 'المفضلة', labelEn: 'Favorites' },
  { id: 'najdi', labelAr: 'نجدي وتراثي', labelEn: 'Najdi Heritage' },
  { id: 'enthusiastic', labelAr: 'حماسي وعرضة', labelEn: 'Ardah & Pride' },
  { id: 'emotional', labelAr: 'شجي وعاطفي', labelEn: 'Soulful & Shaji' },
  { id: 'wedding', labelAr: 'زفات وأفراح', labelEn: 'Zaffa & Events' },
  { id: 'gulf_tarab', labelAr: 'طرب خليجي', labelEn: 'Gulf Tarab' },
  { id: 'southern_hijazi', labelAr: 'جنوبي وحجازي', labelEn: 'Southern & Hijazi' },
];

export interface GulfMelodyTemplate {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  category: GulfMelodyCategory;
  occasionAr: string;
  occasionEn: string;
  maqam: string;
  regionalStyle: string;
  rhythmKey: string;
  bpm: number;
  variant: PreviewVariant;
  leadTimbre: LeadTimbre;
  pattern: number[]; // 16 steps: -1 = rest, 0..7 = Maqam scale degree
}

export const MAQAM_DEGREE_LABELS: Array<{ degree: number; shortAr: string; solfegeAr: string; shortEn: string }> = [
  { degree: 7, shortAr: '٨ جواب', solfegeAr: 'جواب (أوكتاف)', shortEn: '8va' },
  { degree: 6, shortAr: '٧ سابعة', solfegeAr: 'الدرجة السابعة', shortEn: '7th' },
  { degree: 5, shortAr: '٦ سادسة', solfegeAr: 'الدرجة السادسة', shortEn: '6th' },
  { degree: 4, shortAr: '٥ خامسة', solfegeAr: 'الغمّاز (الخامسة)', shortEn: '5th' },
  { degree: 3, shortAr: '٤ رابعة', solfegeAr: 'الدرجة الرابعة', shortEn: '4th' },
  { degree: 2, shortAr: '٣ ثالثة', solfegeAr: 'الدرجة الثالثة', shortEn: '3rd' },
  { degree: 1, shortAr: '٢ ثانية', solfegeAr: 'الدرجة الثانية', shortEn: '2nd' },
  { degree: 0, shortAr: '١ قرار', solfegeAr: 'القرار (الأساس)', shortEn: 'Root' },
];

export const GULF_MELODY_TEMPLATES: GulfMelodyTemplate[] = [
  {
    id: 'samri_najdi_classic',
    nameAr: 'سامري نجدي أصيل',
    nameEn: 'Classic Najdi Samri',
    descAr: 'جملة سامرية متزنة بصعود دافئ على البياتي واستقرار رصين على القرار',
    descEn: 'Authentic Najdi Samri contour on Maqam Bayati with balanced cadence',
    category: 'najdi',
    occasionAr: 'مجالس وسمر',
    occasionEn: 'Majlis & Gatherings',
    maqam: 'bayati',
    regionalStyle: 'samri',
    rhythmKey: 'samri',
    bpm: 94,
    variant: 'A',
    leadTimbre: 'nay',
    pattern: [0, 2, 3, 4, 3, 2, 1, 0, -1, 4, 5, 4, 3, 2, 1, 0],
  },
  {
    id: 'ardah_pride_march',
    nameAr: 'عرضة فخر حماسية',
    nameEn: 'Saudi Ardah Anthem',
    descAr: 'نداء وجواب مهيب على مقام الحجاز بطاقة عالية ومطلع قوي',
    descEn: 'Commanding Saudi Ardah call-and-response melody on Maqam Hijaz',
    category: 'enthusiastic',
    occasionAr: 'فخر ووطنية',
    occasionEn: 'Pride & National',
    maqam: 'hijaz',
    regionalStyle: 'ardah',
    rhythmKey: 'ardah',
    bpm: 120,
    variant: 'C',
    leadTimbre: 'oud_lead',
    pattern: [4, 4, 5, 7, 5, 4, 3, -1, 7, 6, 5, 4, 3, 2, 0, -1],
  },
  {
    id: 'hajeeni_desert_soul',
    nameAr: 'هجيني شجي صحراوي',
    nameEn: 'Desert Hajeeni Shaji',
    descAr: 'مسار شجي هادئ على مقام الصبا يبرز الحنين والوقفة الشعرية',
    descEn: 'Soulful desert Hajeeni phrasing on Maqam Saba with expressive pauses',
    category: 'emotional',
    occasionAr: 'حنين وشوق',
    occasionEn: 'Longing & Poetry',
    maqam: 'saba',
    regionalStyle: 'hajeeni',
    rhythmKey: 'hajeeni',
    bpm: 84,
    variant: 'A',
    leadTimbre: 'rababa',
    pattern: [2, 3, 2, 1, 0, -1, 3, 4, 3, 2, 1, 2, 1, 0, -1, 0],
  },
  {
    id: 'khobaiti_festive_hook',
    nameAr: 'خبيتي حجازي مبهج',
    nameEn: 'Festive Hijazi Khobaiti',
    descAr: 'لحن احتفالي متسارع على مقام الرست مناسب للأفراح والمناسبات',
    descEn: 'Upbeat celebratory Hijazi Khobaiti hook on bright Maqam Rast',
    category: 'southern_hijazi',
    occasionAr: 'أفراح وحفلات',
    occasionEn: 'Festive Celebrations',
    maqam: 'rast',
    regionalStyle: 'khobaiti',
    rhythmKey: 'khobaiti',
    bpm: 116,
    variant: 'B',
    leadTimbre: 'oud_lead',
    pattern: [0, 2, 4, 4, 5, 4, 2, 3, 4, 5, 6, 5, 4, 2, 1, 0],
  },
  {
    id: 'adani_tarab_phrase',
    nameAr: 'عدني طربي خليجي',
    nameEn: 'Gulf Adani Tarab',
    descAr: 'جملة طربية رشيقة على مقام الكرد تبرز نقرات العود والمرواس',
    descEn: 'Expressive Gulf Adani tarab motif on Maqam Kurd tailored for Oud',
    category: 'gulf_tarab',
    occasionAr: 'طرب وسمرات',
    occasionEn: 'Tarab & Oud Sessions',
    maqam: 'kurd',
    regionalStyle: 'adani',
    rhythmKey: 'adani',
    bpm: 102,
    variant: 'B',
    leadTimbre: 'oud_lead',
    pattern: [0, 1, 3, 4, 5, 4, 3, -1, 5, 6, 5, 4, 3, 1, 0, -1],
  },
  {
    id: 'royal_zaffa_anthem',
    nameAr: 'زفة ملكية فخمة',
    nameEn: 'Royal Gulf Zaffa',
    descAr: 'لحن مهيب متدرج الصعود على مقام النهاوند للمداخل الملكية والزفات',
    descEn: 'Majestic ceremonial Zaffa melody on Maqam Nahawand',
    category: 'wedding',
    occasionAr: 'زواج وزفات',
    occasionEn: 'Weddings & Zaffa',
    maqam: 'nahawand',
    regionalStyle: 'zaffa_gulf',
    rhythmKey: 'zaffa_gulf',
    bpm: 92,
    variant: 'B',
    leadTimbre: 'nay',
    pattern: [0, 2, 4, 5, 4, 2, 3, -1, 4, 5, 7, 5, 4, 2, 0, -1],
  },
  {
    id: 'janoubi_khatwah_sway',
    nameAr: 'خطوة جنوبية عسيرية',
    nameEn: 'Southern Asiri Khatwah',
    descAr: 'نبض لحني متمايل على البياتي ينسجم مع إيقاع الخطوة العسيرية',
    descEn: 'Swaying Southern Asiri Khatwah motif built on Maqam Bayati',
    category: 'southern_hijazi',
    occasionAr: 'مناسبات جنوبية',
    occasionEn: 'Asiri Heritage',
    maqam: 'bayati',
    regionalStyle: 'janoubi',
    rhythmKey: 'khatwah',
    bpm: 98,
    variant: 'A',
    leadTimbre: 'nay',
    pattern: [0, 3, 2, 3, 4, 3, 2, 0, 2, 3, 4, 3, 2, 1, 0, -1],
  },
  {
    id: 'mashoub_nabati_majlis',
    nameAr: 'مسحوب نبطي وقور',
    nameEn: 'Noble Nabati Mashoub',
    descAr: 'لحن مسحوب أصيل على مقام البياتي بوقفات شطر واضحة للقصائد النبطية الطويلة',
    descEn: 'Stately Mashoub contour on Maqam Bayati crafted for classic Nabati poetry',
    category: 'najdi',
    occasionAr: 'قصائد نبطية',
    occasionEn: 'Nabati Poetry',
    maqam: 'bayati',
    regionalStyle: 'najdi',
    rhythmKey: 'hajeeni',
    bpm: 88,
    variant: 'A',
    leadTimbre: 'rababa',
    pattern: [3, 4, 3, 2, 1, 2, 0, -1, 4, 5, 4, 3, 2, 1, 0, -1],
  },
  {
    id: 'dosari_thunder_pride',
    nameAr: 'شيلة دوسري قوية',
    nameEn: 'Dosari Thunder Pride',
    descAr: 'جملة حماسية متماسكة على مقام الحجاز متناغمة مع الإيقاع الدوسري السريع',
    descEn: 'Driving Dosari pride phrase on Maqam Hijaz with crisp rhythmic punches',
    category: 'enthusiastic',
    occasionAr: 'مدح وقبيلة',
    occasionEn: 'Tribal & Pride',
    maqam: 'hijaz',
    regionalStyle: 'dosari',
    rhythmKey: 'dosari',
    bpm: 114,
    variant: 'C',
    leadTimbre: 'oud_lead',
    pattern: [0, 3, 3, 4, 5, 4, 3, 1, 4, 5, 6, 5, 4, 3, 1, 0],
  },
  {
    id: 'naqouz_gulf_bounce',
    nameAr: 'ناقوز خليجي راقص',
    nameEn: 'Gulf Naqouz Groove',
    descAr: 'حركة لحنية مشرقة على مقام الرست بإيقاع ناقوز خليجي احتفالي',
    descEn: 'Bouncy festive Gulf Naqouz hook on Maqam Rast for joyful nights',
    category: 'gulf_tarab',
    occasionAr: 'احتفالات وطرب',
    occasionEn: 'Festive Gulf Night',
    maqam: 'rast',
    regionalStyle: 'naqouz',
    rhythmKey: 'naqouz',
    bpm: 110,
    variant: 'B',
    leadTimbre: 'oud_lead',
    pattern: [0, 2, 3, 4, -1, 4, 5, 4, 2, 4, 6, 5, 4, 2, 0, -1],
  },
  {
    id: 'badawi_rally_charge',
    nameAr: 'بداوي حماسي متصاعد',
    nameEn: 'Energetic Badawi Rally',
    descAr: 'صعود حماسي متكرر نحو الجواب لإشعال الأجواء في المناسبات والبطولات',
    descEn: 'High-energy ascending Badawi motif pushing to the upper octave',
    category: 'enthusiastic',
    occasionAr: 'حماس وفعاليات',
    occasionEn: 'Rallies & Sports',
    maqam: 'hijaz',
    regionalStyle: 'badawi',
    rhythmKey: 'ardah',
    bpm: 126,
    variant: 'C',
    leadTimbre: 'nay',
    pattern: [0, 3, 4, 5, 4, 5, 7, -1, 7, 5, 4, 3, 4, 3, 1, 0],
  },
  {
    id: 'yanbawi_coastal_breeze',
    nameAr: 'ينبعاوي ساحلي عذب',
    nameEn: 'Coastal Yanbawi Breeze',
    descAr: 'نغمة حجازية ساحلية مبهجة على مقام العجم بطابع السمسمية والعود',
    descEn: 'Bright Red Sea Yanbawi melody on Maqam Ajam with joyful bounce',
    category: 'southern_hijazi',
    occasionAr: 'أفراح حجازية',
    occasionEn: 'Hijazi Coastal',
    maqam: 'ajam',
    regionalStyle: 'yanbawi',
    rhythmKey: 'yanbawi',
    bpm: 106,
    variant: 'B',
    leadTimbre: 'oud_lead',
    pattern: [0, 2, 4, 5, 4, 2, 4, -1, 5, 6, 5, 4, 2, 1, 0, -1],
  },
  {
    id: 'najdi_welcome_majlis',
    nameAr: 'ترحيب نجد والضيوف',
    nameEn: 'Najdi Majlis Welcome',
    descAr: 'مطلع ترحيبي دافئ ومهيب على مقام الرست لاستقبال الضيوف والمناسبات الرسمية',
    descEn: 'Warm dignified Maqam Rast welcome melody for VIP receptions',
    category: 'najdi',
    occasionAr: 'ترحيب وضيافة',
    occasionEn: 'Hospitality & VIP',
    maqam: 'rast',
    regionalStyle: 'najdi',
    rhythmKey: 'samri',
    bpm: 96,
    variant: 'A',
    leadTimbre: 'nay',
    pattern: [0, 2, 4, 4, 3, 2, 1, -1, 2, 4, 5, 4, 3, 2, 0, -1],
  },
  {
    id: 'saba_deep_elegy',
    nameAr: 'رثاء وشجن صبا عميق',
    nameEn: 'Deep Saba Reflection',
    descAr: 'لحن بطيء شديد التأثير على مقام الصبا يحفظ وقار قصائد الرثاء والعتاب',
    descEn: 'Slow deeply moving Maqam Saba motif for elegies and reflection',
    category: 'emotional',
    occasionAr: 'رثاء وعتاب',
    occasionEn: 'Elegy & Reflection',
    maqam: 'saba',
    regionalStyle: 'samri',
    rhythmKey: 'hajeeni',
    bpm: 74,
    variant: 'A',
    leadTimbre: 'rababa',
    pattern: [3, 2, 1, -1, 2, 3, 2, 1, 0, -1, 1, 2, 1, 0, -1, 0],
  },
  {
    id: 'graduation_joy_anthem',
    nameAr: 'فرحة تخرج ونجاح',
    nameEn: 'Graduation Celebration',
    descAr: 'جملة مشرقة ومتفائلة على مقام العجم بإيقاع خليجي معاصر للاحتفاء بالإنجاز',
    descEn: 'Uplifting modern Gulf celebration hook on bright Maqam Ajam',
    category: 'wedding',
    occasionAr: 'تخرج وإنجاز',
    occasionEn: 'Graduation & Joy',
    maqam: 'ajam',
    regionalStyle: 'khaleeji',
    rhythmKey: 'khaleeji',
    bpm: 112,
    variant: 'B',
    leadTimbre: 'nay',
    pattern: [0, 2, 4, 5, 7, 5, 4, -1, 4, 5, 6, 5, 4, 2, 0, -1],
  },
  {
    id: 'khaleeji_night_kurd',
    nameAr: 'ليالي الخليج العاطفية',
    nameEn: 'Modern Khaleeji Kurd',
    descAr: 'مسار عاطفي انسيابي على مقام الكرد مثالي للشيلات الهادئة والإهداءات الخاصة',
    descEn: 'Smooth contemporary Maqam Kurd contour for romantic dedications',
    category: 'gulf_tarab',
    occasionAr: 'عاطفي وإهداءات',
    occasionEn: 'Romantic & Modern',
    maqam: 'kurd',
    regionalStyle: 'khaleeji',
    rhythmKey: 'khaleeji',
    bpm: 82,
    variant: 'A',
    leadTimbre: 'nay',
    pattern: [4, 3, 2, 1, 0, -1, 1, 3, 4, 5, 4, 3, 2, 1, 0, -1],
  },
];

export interface StudioArrangementConfig {
  title: string;
  lyrics: string;
  variant: PreviewVariant;
  maqam: string;
  regionalStyle: string;
  bpm: number;
  durationSec: number;
  noMusic: boolean;
  // Manual Step-by-Step Melody Composer Fields
  melodyTemplateId?: string;
  melodyPattern?: number[]; // 16 steps: -1 = rest, 0..7 = Maqam degree
  leadTimbre?: LeadTimbre;
  // Artist Vocal Compositing & Gulf Chorus Harmonies Fields
  vocalPerformanceType?: VocalPerformanceMode;
  vocalBalance?: number; // 20..100
  vocalEntryDelaySec?: number; // 0.2..4.0
  vocalBypass?: boolean; // A/B instrumental vs vocal toggle
  gulfChorusMode?: GulfChorusMode;
  gulfChorusLevel?: number; // 0..100
  gulfChorusSpread?: number; // 0..100
  gulfChorusHarmonyInterval?: GulfChorusHarmonyInterval;
  gulfChorusOnlyInChorus?: boolean;
  // Core & Advanced Reverb
  reverb: number; // 0..100 wet mix
  reverbType: ReverbSpaceType;
  reverbDecaySec: number; // 0.6..6.0
  reverbPreDelayMs: number; // 0..120
  reverbDampingHz: number; // 1400..9000
  reverbLowCutHz: number; // 80..500
  reverbShimmer: number; // 0..100 golden harmonic tail
  // Core & Advanced Echo / Delay
  echo: number; // 0..100 wet mix
  echoMode: EchoMode;
  echoSync: EchoSyncDivision;
  echoFeedback: number; // 0..72
  echoToneHz: number; // 1200..7500
  // Dedicated Vocal/Lead Luxury Send & Stereo Field
  vocalFxSend: number; // 0..150
  stereoWidth: number; // 0..100
  // 3-Band EQ & Trim/Fades
  eqLowDb: number; // -12..12
  eqMidDb: number; // -12..12
  eqHighDb: number; // -12..12
  trimStartSec: number;
  trimEndSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  channels: Record<StemKey, StemChannelState>;
  rhythmGrid: StudioRhythmGrid;
  // Section-by-Section Shayla Arrangement & Transitions (Intro / Verse / Chorus / Outro)
  arrangementPresetId?: string;
  sections?: ShaylaSectionBlock[];
}

export interface SpatialLuxuryPreset {
  id: string;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  settings: Pick<
    StudioArrangementConfig,
    | 'reverb'
    | 'reverbType'
    | 'reverbDecaySec'
    | 'reverbPreDelayMs'
    | 'reverbDampingHz'
    | 'reverbLowCutHz'
    | 'reverbShimmer'
    | 'echo'
    | 'echoMode'
    | 'echoSync'
    | 'echoFeedback'
    | 'echoToneHz'
    | 'vocalFxSend'
    | 'stereoWidth'
  >;
}

export const SPATIAL_LUXURY_PRESETS: SpatialLuxuryPreset[] = [
  {
    id: 'royal_palace',
    nameAr: 'قصر الضيافة الملكي',
    nameEn: 'Royal Palace Hall',
    descAr: 'فخامة قاعة احتفالات واسعة مع ترديد Ping-Pong متوازن وبريق ذهبي ناعم',
    descEn: 'Majestic concert hall decay with golden shimmer and dotted-eighth ping-pong echo',
    settings: {
      reverb: 48,
      reverbType: 'hall',
      reverbDecaySec: 3.2,
      reverbPreDelayMs: 42,
      reverbDampingHz: 4600,
      reverbLowCutHz: 180,
      reverbShimmer: 28,
      echo: 28,
      echoMode: 'ping_pong',
      echoSync: '3/16',
      echoFeedback: 34,
      echoToneHz: 3400,
      vocalFxSend: 125,
      stereoWidth: 85,
    },
  },
  {
    id: 'ardah_arena',
    nameAr: 'مسرح العرضة الكبرى',
    nameEn: 'Grand Ardah Arena',
    descAr: 'عمق مسرحي ملحمي يحافظ على قوة الدف والصفقة مع امتداد صوتي مهيب',
    descEn: 'Epic wide arena depth keeping Daf punch tight while vocals soar across the stage',
    settings: {
      reverb: 54,
      reverbType: 'arena',
      reverbDecaySec: 4.1,
      reverbPreDelayMs: 56,
      reverbDampingHz: 5400,
      reverbLowCutHz: 240,
      reverbShimmer: 22,
      echo: 32,
      echoMode: 'ping_pong',
      echoSync: '1/4',
      echoFeedback: 38,
      echoToneHz: 3800,
      vocalFxSend: 135,
      stereoWidth: 92,
    },
  },
  {
    id: 'majlis_warm',
    nameAr: 'مجلس نجد الدافئ',
    nameEn: 'Warm Najdi Majlis',
    descAr: 'انعكاس خشبي دافئ وقريب يبرز نقرات العود وصفاء الإنشاد النجدي',
    descEn: 'Intimate woody acoustics spotlighting authentic Oud resonance and crisp vocals',
    settings: {
      reverb: 32,
      reverbType: 'majlis',
      reverbDecaySec: 1.4,
      reverbPreDelayMs: 18,
      reverbDampingHz: 2900,
      reverbLowCutHz: 150,
      reverbShimmer: 8,
      echo: 18,
      echoMode: 'slapback',
      echoSync: '1/8',
      echoFeedback: 18,
      echoToneHz: 2600,
      vocalFxSend: 105,
      stereoWidth: 72,
    },
  },
  {
    id: 'desert_canyon',
    nameAr: 'صدى الصحراء والوادي',
    nameEn: 'Desert Canyon Echo',
    descAr: 'ترديد مفتوح ومتعاقب يميناً ويساراً يليق بالشيلات الشجية والهجيني',
    descEn: 'Expansive open-air canyon reflections with hypnotic stereo ping-pong repeats',
    settings: {
      reverb: 56,
      reverbType: 'desert_canyon',
      reverbDecaySec: 4.8,
      reverbPreDelayMs: 72,
      reverbDampingHz: 3800,
      reverbLowCutHz: 220,
      reverbShimmer: 34,
      echo: 42,
      echoMode: 'ping_pong',
      echoSync: '3/16',
      echoFeedback: 46,
      echoToneHz: 3000,
      vocalFxSend: 140,
      stereoWidth: 96,
    },
  },
  {
    id: 'gold_plate',
    nameAr: 'بليت الاستوديو الذهبي',
    nameEn: 'Gold Vocal Plate',
    descAr: 'صدى استوديو كثيف وحريري مخصص لإبراز فخامة المنشد والزفات الراقية',
    descEn: 'Silky dense vintage studio plate with refined shimmer for ceremonial vocals',
    settings: {
      reverb: 44,
      reverbType: 'plate',
      reverbDecaySec: 2.5,
      reverbPreDelayMs: 28,
      reverbDampingHz: 6200,
      reverbLowCutHz: 200,
      reverbShimmer: 40,
      echo: 24,
      echoMode: 'tape_warm',
      echoSync: '1/8',
      echoFeedback: 30,
      echoToneHz: 2800,
      vocalFxSend: 130,
      stereoWidth: 82,
    },
  },
  {
    id: 'epic_dome',
    nameAr: 'قبة المهرجان الملحمية',
    nameEn: 'Epic Grand Dome',
    descAr: 'أقصى درجات الفخامة والامتداد السينمائي مع هالة Shimmer ملكية',
    descEn: 'Maximum cinematic grandeur with 5.4s dome tail and luminous harmonic shimmer',
    settings: {
      reverb: 64,
      reverbType: 'cathedral',
      reverbDecaySec: 5.4,
      reverbPreDelayMs: 64,
      reverbDampingHz: 5200,
      reverbLowCutHz: 250,
      reverbShimmer: 52,
      echo: 36,
      echoMode: 'ping_pong',
      echoSync: '1/4',
      echoFeedback: 44,
      echoToneHz: 3600,
      vocalFxSend: 145,
      stereoWidth: 100,
    },
  },
];

export const REVERB_SPACE_OPTIONS: Array<{
  id: ReverbSpaceType;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'hall', labelAr: 'قاعة ملكية (Royal Hall)', labelEn: 'Royal Hall' },
  { id: 'arena', labelAr: 'مسرح عرضة (Grand Arena)', labelEn: 'Grand Arena' },
  { id: 'majlis', labelAr: 'مجلس نجدي (Warm Majlis)', labelEn: 'Warm Majlis' },
  { id: 'plate', labelAr: 'بليت ذهبي (Gold Plate)', labelEn: 'Gold Plate' },
  { id: 'desert_canyon', labelAr: 'صدى الصحراء (Desert Canyon)', labelEn: 'Desert Canyon' },
  { id: 'cathedral', labelAr: 'قبة ملحمية (Grand Dome)', labelEn: 'Grand Dome' },
];

export const ECHO_MODE_OPTIONS: Array<{
  id: EchoMode;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'ping_pong', labelAr: 'ترديد متبادل (Ping-Pong L↔R)', labelEn: 'Ping-Pong L↔R' },
  { id: 'stereo', labelAr: 'ستيريو واسع (Wide Stereo)', labelEn: 'Wide Stereo' },
  { id: 'tape_warm', labelAr: 'صدى شريط دافئ (Warm Tape)', labelEn: 'Warm Analog Tape' },
  { id: 'slapback', labelAr: 'ارتداد سريع (Studio Slapback)', labelEn: 'Studio Slapback' },
];

export const ECHO_SYNC_OPTIONS: Array<{
  id: EchoSyncDivision;
  labelAr: string;
  labelEn: string;
  beats: number;
}> = [
  { id: '1/8', labelAr: 'سريع (1/8)', labelEn: '1/8 Eighth', beats: 0.5 },
  { id: '3/16', labelAr: 'خليجي منقوط (3/16)', labelEn: '3/16 Dotted', beats: 0.75 },
  { id: '1/4', labelAr: 'متزن (1/4)', labelEn: '1/4 Quarter', beats: 1.0 },
  { id: '3/8', labelAr: 'ملحمي واسع (3/8)', labelEn: '3/8 Dotted Qtr', beats: 1.5 },
];

export const STUDIO_MAQAM_SCALES: Record<string, number[]> = {
  bayati: [1.0, 1.0905, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2.0],
  hijaz: [1.0, 1.0595, 1.2599, 1.3348, 1.4983, 1.5874, 1.7818, 2.0],
  saba: [1.0, 1.0905, 1.1892, 1.2599, 1.4983, 1.5874, 1.7818, 2.0],
  rast: [1.0, 1.1225, 1.224, 1.3348, 1.4983, 1.6818, 1.834, 2.0],
  nahawand: [1.0, 1.1225, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2.0],
  kurd: [1.0, 1.0595, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2.0],
  ajam: [1.0, 1.1225, 1.2599, 1.3348, 1.4983, 1.6818, 1.8877, 2.0],
};

export type GulfRhythmRegion = 'najdi' | 'hijazi' | 'khaleeji' | 'janoubi' | 'energetic';

export interface GulfRhythmPreset {
  id: string;
  nameAr: string;
  nameEn: string;
  region: GulfRhythmRegion;
  regionLabelAr: string;
  regionLabelEn: string;
  timeSignature: string;
  descAr: string;
  descEn: string;
  bpm: number;
  defaultMaqam: string;
  regionalStyle: string;
  grid: StudioRhythmGrid;
}

export const RHYTHM_PRESETS: Record<string, GulfRhythmPreset> = {
  samri: {
    id: 'samri',
    nameAr: 'السامري النجدي',
    nameEn: 'Najdi Samri',
    region: 'najdi',
    regionLabelAr: 'نجدي',
    regionLabelEn: 'Najdi',
    timeSignature: '4/4',
    descAr: 'إيقاع سامري نجدي أصيل بضربات دم متزنة وصفقة نجدية دافئة',
    descEn: 'Authentic Najdi Samri pulse with grounded Daf Dum and warm collective claps',
    bpm: 94,
    defaultMaqam: 'bayati',
    regionalStyle: 'samri',
    grid: {
      dum: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
      tak: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      oud: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
    },
  },
  ardah: {
    id: 'ardah',
    nameAr: 'العرضة النجدية',
    nameEn: 'Saudi Ardah',
    region: 'najdi',
    regionLabelAr: 'نجدي · وطني',
    regionLabelEn: 'Najdi · Epic',
    timeSignature: '4/4',
    descAr: 'إيقاع العرضة السعودية المهيب بالطبول الثقيلة والصفقة الحماسية',
    descEn: 'Majestic Saudi Ardah march with commanding frame drums and ceremonial claps',
    bpm: 120,
    defaultMaqam: 'hijaz',
    regionalStyle: 'ardah',
    grid: {
      dum: [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
      tak: [0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      oud: [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
    },
  },
  khobaiti: {
    id: 'khobaiti',
    nameAr: 'الخبيتي الحجازي',
    nameEn: 'Hijazi Khobaiti',
    region: 'hijazi',
    regionLabelAr: 'حجازي',
    regionLabelEn: 'Hijazi',
    timeSignature: '2/4',
    descAr: 'إيقاع الخبيتي المتسارع المبهج بزير وطار متلاحق وصفقة احتفالية',
    descEn: 'Lively Hijazi Khobaiti groove driven by brisk Tar rhythms and festive claps',
    bpm: 116,
    defaultMaqam: 'rast',
    regionalStyle: 'khobaiti',
    grid: {
      dum: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
      tak: [0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1],
      claps: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      oud: [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0],
    },
  },
  dosari: {
    id: 'dosari',
    nameAr: 'الدوسري الأصيل',
    nameEn: 'Dosari Groove',
    region: 'najdi',
    regionLabelAr: 'دوسري · نجدي',
    regionLabelEn: 'Dosari',
    timeSignature: '4/4',
    descAr: 'إيقاع دوسري قوي ومتناغم بحضور واضح للدف والصفقة لشيلات الفخر والأفراح',
    descEn: 'Powerful Dosari folk beat pairing punchy Daf lows with crisp synchronized claps',
    bpm: 108,
    defaultMaqam: 'bayati',
    regionalStyle: 'dosari',
    grid: {
      dum: [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0],
      tak: [0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      oud: [1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
    },
  },
  khaleeji: {
    id: 'khaleeji',
    nameAr: 'الخليجي الحديث (رومبا)',
    nameEn: 'Modern Khaleeji',
    region: 'khaleeji',
    regionLabelAr: 'خليجي عصري',
    regionLabelEn: 'Khaleeji',
    timeSignature: '4/4',
    descAr: 'إيقاع خليجي استوديو عصري متوازن يناسب الشيلات الحديثة والزفات',
    descEn: 'Balanced modern Gulf studio rhythm tailored for contemporary Shaylat and Zaffa',
    bpm: 104,
    defaultMaqam: 'nahawand',
    regionalStyle: 'khaleeji',
    grid: {
      dum: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0],
      tak: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      oud: [1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0],
    },
  },
  adani: {
    id: 'adani',
    nameAr: 'العدني الخليجي الطربي',
    nameEn: 'Gulf Adani',
    region: 'khaleeji',
    regionLabelAr: 'خليجي طربي',
    regionLabelEn: 'Khaleeji Tarab',
    timeSignature: '4/4',
    descAr: 'إيقاع عدني خليجي طربي بتقطيعات مرواس متزنة تبرز العود والشجن',
    descEn: 'Expressive Gulf Adani rhythm with intricate Mirwas syncopation for Oud and Tarab',
    bpm: 102,
    defaultMaqam: 'kurd',
    regionalStyle: 'adani',
    grid: {
      dum: [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0],
      tak: [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
      oud: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
    },
  },
  khatwah: {
    id: 'khatwah',
    nameAr: 'الخطوة الجنوبية',
    nameEn: 'Southern Khatwah',
    region: 'janoubi',
    regionLabelAr: 'جنوبي · عسيري',
    regionLabelEn: 'Southern',
    timeSignature: '4/4',
    descAr: 'إيقاع الخطوة العسيرية والجنوبية بنبض متدرج وصفقة جماعية رشيقة',
    descEn: 'Iconic Asiri Southern Khatwah cadence with swaying percussion and rhythmic claps',
    bpm: 98,
    defaultMaqam: 'bayati',
    regionalStyle: 'janoubi',
    grid: {
      dum: [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      tak: [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0],
      claps: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      oud: [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0],
    },
  },
  hajeeni: {
    id: 'hajeeni',
    nameAr: 'الهجيني والمسحوب',
    nameEn: 'Hajeeni & Mas-houb',
    region: 'najdi',
    regionLabelAr: 'شجي · بدوي',
    regionLabelEn: 'Desert Shaji',
    timeSignature: '4/4',
    descAr: 'إيقاع الهجيني الهادئ المنطلق للشيلات الشجية والقصائد النبطية العذبة',
    descEn: 'Flowing desert Hajeeni pulse designed for soulful Nabati poetry and calm ballads',
    bpm: 84,
    defaultMaqam: 'saba',
    regionalStyle: 'hajeeni',
    grid: {
      dum: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
      tak: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      oud: [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0],
    },
  },
  naqouz: {
    id: 'naqouz',
    nameAr: 'الناقوز الخليجي',
    nameEn: 'Gulf Naqouz',
    region: 'khaleeji',
    regionLabelAr: 'خليجي',
    regionLabelEn: 'Khaleeji',
    timeSignature: '6/8',
    descAr: 'إيقاع الناقوز المتأرجح السريع بضربات طار رشيقة وحضور مسرحي مبهج',
    descEn: 'Rolling Gulf Naqouz swing with buoyant percussion ideal for joyful celebrations',
    bpm: 112,
    defaultMaqam: 'ajam',
    regionalStyle: 'naqouz',
    grid: {
      dum: [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0],
      tak: [0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0],
      claps: [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
      oud: [1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0],
    },
  },
  yanbawi: {
    id: 'yanbawi',
    nameAr: 'الينبعاوي الساحلي',
    nameEn: 'Coastal Yanbawi',
    region: 'hijazi',
    regionLabelAr: 'حجازي ساحلي',
    regionLabelEn: 'Hijazi Coastal',
    timeSignature: '4/4',
    descAr: 'إيقاع ينبعاوي بحري مبهج بتصفيق ثنائي سريع ونقرات عود راقصة',
    descEn: 'Red Sea Yanbawi maritime rhythm with brisk double claps and joyful Oud accents',
    bpm: 110,
    defaultMaqam: 'rast',
    regionalStyle: 'yanbawi',
    grid: {
      dum: [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
      tak: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
      claps: [0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0],
      oud: [1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0],
    },
  },
  badawi: {
    id: 'badawi',
    nameAr: 'البداوي الحماسي',
    nameEn: 'Energetic Badawi',
    region: 'energetic',
    regionLabelAr: 'حماسي سريع',
    regionLabelEn: 'High Energy',
    timeSignature: '4/4',
    descAr: 'إيقاع بداوي سريع ومتصاعد للشيلات الحماسية القوية والمسيرات والفعاليات',
    descEn: 'Driving fast-tempo Badawi beat built for high-energy rallies and proud anthems',
    bpm: 128,
    defaultMaqam: 'hijaz',
    regionalStyle: 'badawi',
    grid: {
      dum: [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
      tak: [0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1],
      oud: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    },
  },
  zaffa_gulf: {
    id: 'zaffa_gulf',
    nameAr: 'الزفة الملكية الخليجية',
    nameEn: 'Royal Gulf Zaffa',
    region: 'energetic',
    regionLabelAr: 'زفات وأفراح',
    regionLabelEn: 'Royal Zaffa',
    timeSignature: '4/4',
    descAr: 'إيقاع زفة ملكية فخمة بوقع متمهّل ومهيب لليالي الزواج والمناسبات الكبرى',
    descEn: 'Stately royal wedding Zaffa cadence with majestic slow Daf hits and celebratory claps',
    bpm: 92,
    defaultMaqam: 'nahawand',
    regionalStyle: 'zaffa_gulf',
    grid: {
      dum: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0],
      tak: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1],
      claps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      oud: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0],
    },
  },
};

export const GULF_RHYTHM_LIST: GulfRhythmPreset[] = Object.values(RHYTHM_PRESETS);

export function createDefaultStudioConfig(): StudioArrangementConfig {
  return {
    title: 'راية العز النجدية',
    lyrics:
      'يا دارنا اللي للمكارم منارة\nفي ظل عزك نرتقي للمعالي\nراية فخرنا فوق هام الصدارة\nوالمجد يبقى شامخٍ ما يبالي',
    variant: 'A',
    maqam: 'bayati',
    regionalStyle: 'najdi',
    bpm: 96,
    durationSec: 20,
    noMusic: false,
    melodyTemplateId: 'samri_najdi_classic',
    melodyPattern: [...GULF_MELODY_TEMPLATES[0].pattern],
    leadTimbre: 'nay',
    vocalPerformanceType: 'solo',
    vocalBalance: 82,
    vocalEntryDelaySec: 0.85,
    vocalBypass: false,
    gulfChorusMode: 'raddat',
    gulfChorusLevel: 58,
    gulfChorusSpread: 80,
    gulfChorusHarmonyInterval: 'fifth',
    gulfChorusOnlyInChorus: false,
    // Luxury Royal Hall default spatial signature
    reverb: 46,
    reverbType: 'hall',
    reverbDecaySec: 3.1,
    reverbPreDelayMs: 40,
    reverbDampingHz: 4600,
    reverbLowCutHz: 180,
    reverbShimmer: 26,
    echo: 26,
    echoMode: 'ping_pong',
    echoSync: '3/16',
    echoFeedback: 32,
    echoToneHz: 3400,
    vocalFxSend: 125,
    stereoWidth: 84,
    eqLowDb: 1,
    eqMidDb: 1,
    eqHighDb: 0,
    trimStartSec: 0,
    trimEndSec: 20,
    fadeInSec: 0.4,
    fadeOutSec: 0.8,
    channels: {
      lead: { volume: 82, pan: 0, muted: false, solo: false },
      oud: { volume: 85, pan: -18, muted: false, solo: false },
      daf: { volume: 80, pan: 0, muted: false, solo: false },
      claps: { volume: 68, pan: 16, muted: false, solo: false },
      strings: { volume: 58, pan: 10, muted: false, solo: false },
      bass: { volume: 62, pan: 0, muted: false, solo: false },
    },
    rhythmGrid: {
      dum: [...RHYTHM_PRESETS.samri.grid.dum],
      tak: [...RHYTHM_PRESETS.samri.grid.tak],
      claps: [...RHYTHM_PRESETS.samri.grid.claps],
      oud: [...RHYTHM_PRESETS.samri.grid.oud],
    },
    arrangementPresetId: 'classic_gulf_arc',
    sections: createDefaultShaylaSections(),
  };
}

const MELODY_PATTERNS: Record<PreviewVariant, number[]> = {
  A: [0, 2, 3, 4, 3, 2, 1, 0, -1, 4, 5, 4, 3, 2, 1, 0],
  B: [0, 3, 4, 5, 4, 3, 2, -1, 3, 5, 6, 5, 4, 3, 2, 0],
  C: [4, 4, 5, 7, 5, 4, 3, -1, 7, 6, 5, 4, 3, 2, 0, -1],
};

function makeWarmHarmonicCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Asymmetric even-harmonic warmth for silky shimmer & analog tape character
    curve[i] = Math.tanh(x * drive + 0.18 * x * x);
  }
  return curve;
}

function getSyncMultiplier(div: EchoSyncDivision): number {
  switch (div) {
    case '1/8':
      return 0.5;
    case '3/16':
      return 0.75;
    case '1/4':
      return 1.0;
    case '3/8':
      return 1.5;
    default:
      return 0.75;
  }
}

/**
 * Clean real-time Web Audio Multi-Track Arrangement & Luxury Spatial Mastering Engine.
 * Features dedicated Reverb Space Convolver (6 acoustic spaces, pre-delay, mud low-cut,
 * high damping, golden harmonic shimmer) and Ping-Pong / Stereo / Tape / Slapback Echo
 * with independent Vocal/Lead FX send so Shaylat sound grand yet ultra crisp.
 */
export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private fxSendBus: GainNode | null = null;
  private eqLow: BiquadFilterNode | null = null;
  private eqMid: BiquadFilterNode | null = null;
  private eqHigh: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  // Advanced Reverb Chain
  private reverbPreDelay: DelayNode | null = null;
  private reverbLowCut: BiquadFilterNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbDamping: BiquadFilterNode | null = null;
  private reverbGain: GainNode | null = null;
  private shimmerGain: GainNode | null = null;
  private lastIrSignature = '';

  // Advanced Dual-Stereo / Ping-Pong / Tape Echo Chain
  private echoInputGain: GainNode | null = null;
  private echoHighPass: BiquadFilterNode | null = null;
  private delayLeft: DelayNode | null = null;
  private delayRight: DelayNode | null = null;
  private delayToneL: BiquadFilterNode | null = null;
  private delayToneR: BiquadFilterNode | null = null;
  private echoPingPongCross: GainNode | null = null;
  private echoStereoRightIn: GainNode | null = null;
  private echoFeedbackL: GainNode | null = null;
  private echoFeedbackR: GainNode | null = null;
  private echoPanL: StereoPannerNode | null = null;
  private echoPanR: StereoPannerNode | null = null;
  private echoReturnGain: GainNode | null = null;
  private tapeDriveGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;

  private channelGains: Partial<Record<StemKey, GainNode>> = {};
  private channelPanners: Partial<Record<StemKey, StereoPannerNode>> = {};
  private channelFxSends: Partial<Record<StemKey, GainNode>> = {};

  private config: StudioArrangementConfig = createDefaultStudioConfig();
  private vocalBuffer: AudioBuffer | null = null;
  private activeVocalSource: AudioBufferSourceNode | null = null;
  private activeChorusStoppables: Array<{ stop: () => void }> = [];
  private activeChorusGain: GainNode | null = null;
  private activeChorusPanL: StereoPannerNode | null = null;
  private activeChorusPanR: StereoPannerNode | null = null;

  private isPlaying = false;
  private loop = true;
  private metronome = false;
  private timerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private playbackStartCtxTime = 0;
  private elapsedSec = 0;

  private onStepCallback?: (step: number, elapsedSec: number, activeSectionId?: string | null) => void;
  private onEndedCallback?: () => void;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;

      this.fxSendBus = this.ctx.createGain();
      this.fxSendBus.gain.value = 1.0;

      this.eqLow = this.ctx.createBiquadFilter();
      this.eqLow.type = 'lowshelf';
      this.eqLow.frequency.value = 120;

      this.eqMid = this.ctx.createBiquadFilter();
      this.eqMid.type = 'peaking';
      this.eqMid.frequency.value = 1200;
      this.eqMid.Q.value = 1.0;

      this.eqHigh = this.ctx.createBiquadFilter();
      this.eqHigh.type = 'highshelf';
      this.eqHigh.frequency.value = 5500;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 14;
      this.compressor.ratio.value = 3.5;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.16;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.8;

      // =====================================================================
      // ADVANCED REVERB CHAIN (Pre-Delay -> LowCut -> Convolver -> Damping + Shimmer)
      // =====================================================================
      this.reverbPreDelay = this.ctx.createDelay(0.25);
      this.reverbPreDelay.delayTime.value = 0.04;

      this.reverbLowCut = this.ctx.createBiquadFilter();
      this.reverbLowCut.type = 'highpass';
      this.reverbLowCut.frequency.value = 180;
      this.reverbLowCut.Q.value = 0.7;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createAcousticImpulse(
        this.ctx,
        this.config.reverbType,
        this.config.reverbDecaySec
      );
      this.lastIrSignature = `${this.config.reverbType}_${Math.round(this.config.reverbDecaySec * 5)}`;

      this.reverbDamping = this.ctx.createBiquadFilter();
      this.reverbDamping.type = 'lowpass';
      this.reverbDamping.frequency.value = 4600;
      this.reverbDamping.Q.value = 0.7;

      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.28;

      // Parallel Golden Shimmer Harmonic Tail
      const shimmerBp = this.ctx.createBiquadFilter();
      shimmerBp.type = 'bandpass';
      shimmerBp.frequency.value = 1900;
      shimmerBp.Q.value = 0.85;

      const shimmerExciter = this.ctx.createWaveShaper();
      shimmerExciter.curve = makeWarmHarmonicCurve(2.6);
      shimmerExciter.oversample = '2x';

      const shimmerHp = this.ctx.createBiquadFilter();
      shimmerHp.type = 'highpass';
      shimmerHp.frequency.value = 1100;

      this.shimmerGain = this.ctx.createGain();
      this.shimmerGain.gain.value = 0.08;

      this.fxSendBus.connect(this.reverbPreDelay);
      this.reverbPreDelay.connect(this.reverbLowCut);
      this.reverbLowCut.connect(this.reverbNode);
      this.reverbNode.connect(this.reverbDamping);
      this.reverbDamping.connect(this.reverbGain);
      this.reverbGain.connect(this.compressor);

      // Shimmer taps off the lush convolver output
      this.reverbNode.connect(shimmerBp);
      shimmerBp.connect(shimmerExciter);
      shimmerExciter.connect(shimmerHp);
      shimmerHp.connect(this.shimmerGain);
      this.shimmerGain.connect(this.compressor);

      // =====================================================================
      // ADVANCED DUAL-STEREO / PING-PONG / TAPE ECHO CHAIN
      // =====================================================================
      this.echoInputGain = this.ctx.createGain();
      this.echoInputGain.gain.value = 1.0;

      this.echoHighPass = this.ctx.createBiquadFilter();
      this.echoHighPass.type = 'highpass';
      this.echoHighPass.frequency.value = 230;

      const tapeShaper = this.ctx.createWaveShaper();
      tapeShaper.curve = makeWarmHarmonicCurve(1.45);
      this.tapeDriveGain = this.ctx.createGain();
      this.tapeDriveGain.gain.value = 0.9;

      this.delayLeft = this.ctx.createDelay(2.0);
      this.delayRight = this.ctx.createDelay(2.0);
      this.delayLeft.delayTime.value = 0.42;
      this.delayRight.delayTime.value = 0.42;

      this.delayToneL = this.ctx.createBiquadFilter();
      this.delayToneL.type = 'lowpass';
      this.delayToneL.frequency.value = 3400;

      this.delayToneR = this.ctx.createBiquadFilter();
      this.delayToneR.type = 'lowpass';
      this.delayToneR.frequency.value = 3400;

      // Routing switches between Ping-Pong (L -> R -> L) and Dual Stereo (L <-> L, R <-> R)
      this.echoPingPongCross = this.ctx.createGain();
      this.echoPingPongCross.gain.value = 0.95;

      this.echoStereoRightIn = this.ctx.createGain();
      this.echoStereoRightIn.gain.value = 0.0;

      this.echoFeedbackL = this.ctx.createGain();
      this.echoFeedbackL.gain.value = 0.32;

      this.echoFeedbackR = this.ctx.createGain();
      this.echoFeedbackR.gain.value = 0.0;

      this.echoPanL = this.ctx.createStereoPanner();
      this.echoPanL.pan.value = -0.82;
      this.echoPanR = this.ctx.createStereoPanner();
      this.echoPanR.pan.value = 0.82;

      this.echoReturnGain = this.ctx.createGain();
      this.echoReturnGain.gain.value = 0.22;

      this.fxSendBus.connect(this.echoInputGain);
      this.echoInputGain.connect(this.echoHighPass);
      this.echoHighPass.connect(this.tapeDriveGain);
      this.tapeDriveGain.connect(tapeShaper);

      // Left channel always fed by input
      tapeShaper.connect(this.delayLeft);
      // Right channel fed by input only in stereo/slapback/tape mode
      tapeShaper.connect(this.echoStereoRightIn);
      this.echoStereoRightIn.connect(this.delayRight);

      // Left delay -> toneL -> panL -> return
      this.delayLeft.connect(this.delayToneL);
      this.delayToneL.connect(this.echoPanL);
      this.echoPanL.connect(this.echoReturnGain);

      // Ping-pong cross-feed: toneL -> delayRight
      this.delayToneL.connect(this.echoPingPongCross);
      this.echoPingPongCross.connect(this.delayRight);

      // Right delay -> toneR -> panR -> return
      this.delayRight.connect(this.delayToneR);
      this.delayToneR.connect(this.echoPanR);
      this.echoPanR.connect(this.echoReturnGain);

      // Feedback loops:
      // In ping-pong: toneR feeds back to delayLeft via echoFeedbackL
      this.delayToneR.connect(this.echoFeedbackL);
      this.echoFeedbackL.connect(this.delayLeft);
      // In dual stereo/tape: toneR also feeds back to delayRight via echoFeedbackR
      this.delayToneR.connect(this.echoFeedbackR);
      this.echoFeedbackR.connect(this.delayRight);

      this.echoReturnGain.connect(this.compressor);

      // Main Dry Routing: masterGain -> EQ -> compressor -> analyser -> destination
      this.masterGain.connect(this.eqLow);
      this.eqLow.connect(this.eqMid);
      this.eqMid.connect(this.eqHigh);
      this.eqHigh.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // 6 Independent Stem Channel Strips with Dedicated FX Sends
      const keys: StemKey[] = ['lead', 'oud', 'daf', 'claps', 'strings', 'bass'];
      for (const k of keys) {
        const g = this.ctx.createGain();
        const p = this.ctx.createStereoPanner();
        const fxSend = this.ctx.createGain();
        fxSend.gain.value = k === 'bass' ? 0.12 : k === 'daf' ? 0.42 : k === 'lead' ? 1.25 : 0.82;

        g.connect(p);
        p.connect(this.masterGain);
        p.connect(fxSend);
        fxSend.connect(this.fxSendBus);

        this.channelGains[k] = g;
        this.channelPanners[k] = p;
        this.channelFxSends[k] = fxSend;
      }

      // Reusable clean white noise buffer for filtered percussion transients
      const noiseLen = Math.floor(this.ctx.sampleRate * 0.25);
      this.noiseBuffer = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.applyMixAndEffects();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Procedurally synthesizes realistic acoustic Impulse Responses tailored to each
   * Saudi/Gulf performance space (early reflections + diffused stereo late tail).
   */
  private createAcousticImpulse(
    ctx: AudioContext,
    space: ReverbSpaceType,
    decaySec: number
  ): AudioBuffer {
    const safeDecay = Math.max(0.6, Math.min(6.0, decaySec || 2.8));
    const sr = ctx.sampleRate;
    const length = Math.floor(sr * safeDecay);
    const impulse = ctx.createBuffer(2, length, sr);

    // Space acoustic fingerprints
    const profile: Record<
      ReverbSpaceType,
      {
        decayPow: number;
        lpCoeff: number;
        earlyTaps: Array<[number, number]>; // [ms, amp]
        diffusionBuildupMs: number;
      }
    > = {
      majlis: {
        decayPow: 3.4,
        lpCoeff: 0.78,
        earlyTaps: [
          [7, 0.72],
          [14, 0.55],
          [23, 0.42],
          [34, 0.28],
        ],
        diffusionBuildupMs: 12,
      },
      hall: {
        decayPow: 2.5,
        lpCoeff: 0.68,
        earlyTaps: [
          [16, 0.68],
          [29, 0.54],
          [47, 0.44],
          [68, 0.34],
          [94, 0.24],
        ],
        diffusionBuildupMs: 32,
      },
      plate: {
        decayPow: 2.2,
        lpCoeff: 0.46,
        earlyTaps: [
          [4, 0.75],
          [11, 0.62],
          [19, 0.5],
          [31, 0.38],
        ],
        diffusionBuildupMs: 8,
      },
      arena: {
        decayPow: 2.1,
        lpCoeff: 0.62,
        earlyTaps: [
          [26, 0.65],
          [52, 0.54],
          [86, 0.46],
          [124, 0.34],
          [168, 0.25],
        ],
        diffusionBuildupMs: 55,
      },
      desert_canyon: {
        decayPow: 1.9,
        lpCoeff: 0.58,
        earlyTaps: [
          [48, 0.72],
          [112, 0.56],
          [188, 0.44],
          [275, 0.32],
          [380, 0.22],
        ],
        diffusionBuildupMs: 75,
      },
      cathedral: {
        decayPow: 1.75,
        lpCoeff: 0.64,
        earlyTaps: [
          [22, 0.66],
          [46, 0.56],
          [79, 0.48],
          [118, 0.4],
          [165, 0.32],
          [220, 0.24],
        ],
        diffusionBuildupMs: 65,
      },
    };

    const p = profile[space] || profile.hall;
    const buildupSamples = Math.max(1, Math.floor((p.diffusionBuildupMs / 1000) * sr));

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;

      // Dense diffused late tail with smooth natural swell-in (no harsh impulse spike)
      for (let i = 0; i < length; i++) {
        const progress = i / length;
        const swell = i < buildupSamples ? i / buildupSamples : 1.0;
        const env = swell * Math.pow(1 - progress, p.decayPow);
        const white = Math.random() * 2 - 1;
        lp = lp * p.lpCoeff + white * (1 - p.lpCoeff);
        data[i] = lp * env * 0.65;
      }

      // Inject stereo-offset early reflections for authentic architectural depth
      for (let t = 0; t < p.earlyTaps.length; t++) {
        const [ms, amp] = p.earlyTaps[t];
        const stereoOffsetMs = ch === 1 ? (t % 2 === 0 ? 3.5 : -2.8) : 0;
        const idx = Math.floor(((ms + stereoOffsetMs) / 1000) * sr);
        if (idx >= 0 && idx < length - 8) {
          const sign = (t + ch) % 2 === 0 ? 1 : -1;
          // 5-sample smoothed reflection burst so it sounds organic
          for (let k = 0; k < 5; k++) {
            const w = Math.sin(((k + 1) / 6) * Math.PI);
            data[idx + k] += sign * amp * 0.32 * w;
          }
        }
      }
    }
    return impulse;
  }

  public setCallbacks(
    onStep?: (step: number, elapsedSec: number, activeSectionId?: string | null) => void,
    onEnded?: () => void
  ) {
    this.onStepCallback = onStep;
    this.onEndedCallback = onEnded;
  }

  public setTransportFlags(loop: boolean, metronome: boolean) {
    this.loop = loop;
    this.metronome = metronome;
  }

  public updateConfig(next: StudioArrangementConfig) {
    this.config = next;
    this.applyMixAndEffects();
  }

  public async loadVocalBase64(base64Wav: string): Promise<void> {
    const ctx = this.ensureContext();
    const binary = atob(base64Wav);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    this.vocalBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
    // If studio is currently playing, immediately restart so the artist vocal enters in sync
    if (this.isPlaying) {
      this.start(0);
    }
  }

  private stopActiveChorusNodes() {
    for (const node of this.activeChorusStoppables) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    }
    this.activeChorusStoppables = [];
    this.activeChorusGain = null;
    this.activeChorusPanL = null;
    this.activeChorusPanR = null;
  }

  public clearVocalTrack() {
    if (this.activeVocalSource) {
      try {
        this.activeVocalSource.stop();
      } catch {
        // ignore
      }
      this.activeVocalSource = null;
    }
    this.stopActiveChorusNodes();
    this.vocalBuffer = null;
  }

  public hasVocalTrack(): boolean {
    return Boolean(this.vocalBuffer);
  }

  /**
   * Immediately plays a single note in the active Arabic Maqam & selected lead timbre
   * for responsive manual melody grid auditioning.
   */
  public auditionNote(degree: number, durationSec = 0.42) {
    if (degree < 0) return;
    const ctx = this.ensureContext();
    const scale = STUDIO_MAQAM_SCALES[this.config.maqam] || STUDIO_MAQAM_SCALES.bayati;
    const rootFreq =
      this.config.variant === 'A' ? 146.83 : this.config.variant === 'B' ? 164.81 : 130.81;
    const freq = rootFreq * 2 * scale[degree % scale.length] * (degree >= 7 ? 2 : 1);
    const now = ctx.currentTime + 0.01;
    const timbre = this.config.leadTimbre || 'nay';
    const dest = this.channelGains.lead || this.masterGain || ctx.destination;

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    if (timbre === 'oud_lead') {
      osc.type = 'triangle';
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1950, now);
      lp.frequency.exponentialRampToValueAtTime(420, now + durationSec);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    } else if (timbre === 'rababa') {
      osc.type = 'sawtooth';
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(freq * 1.6, now);
      lp.Q.setValueAtTime(1.8, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.06);
      g.gain.setValueAtTime(0.2, now + Math.max(0.08, durationSec - 0.1));
      g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    } else {
      osc.type = 'sine';
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2800, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.26, now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    }

    osc.frequency.setValueAtTime(freq, now);
    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + durationSec + 0.04);
  }

  /**
   * Plays an ascending audition of the currently selected Arabic Maqam (degrees 0..7).
   */
  public auditionScale() {
    const ctx = this.ensureContext();
    const scale = STUDIO_MAQAM_SCALES[this.config.maqam] || STUDIO_MAQAM_SCALES.bayati;
    const rootFreq =
      this.config.variant === 'A' ? 146.83 : this.config.variant === 'B' ? 164.81 : 130.81;
    const dest = this.channelGains.lead || this.masterGain || ctx.destination;
    const base = ctx.currentTime + 0.02;

    for (let deg = 0; deg < 8; deg++) {
      const start = base + deg * 0.18;
      const freq = rootFreq * 2 * scale[deg % scale.length] * (deg >= 7 ? 2 : 1);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.2, start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(g);
      g.connect(dest);
      osc.start(start);
      osc.stop(start + 0.25);
    }
  }

  private auditionNodes: Array<{ stop: (when?: number) => void }> = [];
  private auditionTimer: number | null = null;

  /**
   * Stops any active quick template audition immediately.
   */
  public stopAudition() {
    if (this.auditionTimer !== null) {
      window.clearTimeout(this.auditionTimer);
      this.auditionTimer = null;
    }
    for (const node of this.auditionNodes) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    }
    this.auditionNodes = [];
  }

  /**
   * Previews a Gulf Melody Template's full 16-step phrase with its exact Arabic Maqam,
   * root pitch, lead timbre, and subtle Gulf Daf pulse — without altering active studio config.
   */
  public auditionMelodyTemplate(tpl: GulfMelodyTemplate, onComplete?: () => void) {
    this.stopAudition();
    const ctx = this.ensureContext();
    const scale = STUDIO_MAQAM_SCALES[tpl.maqam] || STUDIO_MAQAM_SCALES.bayati;
    const rootFreq = tpl.variant === 'A' ? 146.83 : tpl.variant === 'B' ? 164.81 : 130.81;
    const stepDur = Math.max(0.11, Math.min(0.24, (60 / Math.max(65, tpl.bpm)) / 4));
    const dest = this.channelGains.lead || this.masterGain || ctx.destination;
    const dafDest = this.channelGains.daf || this.masterGain || ctx.destination;
    const base = ctx.currentTime + 0.03;

    const rPreset = RHYTHM_PRESETS[tpl.rhythmKey];
    const dumGrid = rPreset?.grid?.dum || [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];

    for (let i = 0; i < 16; i++) {
      const start = base + i * stepDur;
      const deg = tpl.pattern[i] ?? -1;

      if (deg >= 0) {
        const freq = rootFreq * 2 * scale[deg % scale.length] * (deg >= 7 ? 2 : 1);
        const noteDur = stepDur * 1.45;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();

        if (tpl.leadTimbre === 'oud_lead') {
          osc.type = 'triangle';
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(2000, start);
          lp.frequency.exponentialRampToValueAtTime(420, start + noteDur);
          g.gain.setValueAtTime(0.001, start);
          g.gain.linearRampToValueAtTime(0.28, start + 0.008);
          g.gain.exponentialRampToValueAtTime(0.001, start + noteDur);
        } else if (tpl.leadTimbre === 'rababa') {
          osc.type = 'sawtooth';
          lp.type = 'bandpass';
          lp.frequency.setValueAtTime(freq * 1.6, start);
          lp.Q.setValueAtTime(1.8, start);
          g.gain.setValueAtTime(0.001, start);
          g.gain.linearRampToValueAtTime(0.2, start + 0.04);
          g.gain.exponentialRampToValueAtTime(0.001, start + noteDur);
        } else {
          osc.type = 'sine';
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(2700, start);
          g.gain.setValueAtTime(0.001, start);
          g.gain.linearRampToValueAtTime(0.24, start + 0.03);
          g.gain.exponentialRampToValueAtTime(0.001, start + noteDur);
        }

        osc.frequency.setValueAtTime(freq, start);
        osc.connect(lp);
        lp.connect(g);
        g.connect(dest);
        osc.start(start);
        osc.stop(start + noteDur + 0.04);
        this.auditionNodes.push(osc);
      }

      // Subtle Daf Dum pulse so user hears the Gulf rhythmic feel during template preview
      if (dumGrid[i]) {
        const dafOsc = ctx.createOscillator();
        const dafG = ctx.createGain();
        dafOsc.type = 'sine';
        dafOsc.frequency.setValueAtTime(102, start);
        dafOsc.frequency.exponentialRampToValueAtTime(48, start + 0.14);
        dafG.gain.setValueAtTime(0.001, start);
        dafG.gain.linearRampToValueAtTime(0.22, start + 0.005);
        dafG.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
        dafOsc.connect(dafG);
        dafG.connect(dafDest);
        dafOsc.start(start);
        dafOsc.stop(start + 0.18);
        this.auditionNodes.push(dafOsc);
      }
    }

    const totalMs = Math.ceil((16 * stepDur + 0.35) * 1000);
    this.auditionTimer = window.setTimeout(() => {
      this.auditionNodes = [];
      this.auditionTimer = null;
      onComplete?.();
    }, totalMs);
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) {
      target.fill(0);
      return false;
    }
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  private applyMixAndEffects() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const anySolo = (Object.keys(this.config.channels) as StemKey[]).some(
      (k) => this.config.channels[k].solo
    );

    const vocalSendScale = Math.max(0, Math.min(1.5, (this.config.vocalFxSend ?? 120) / 100));

    (Object.keys(this.config.channels) as StemKey[]).forEach((k) => {
      const ch = this.config.channels[k];
      const gainNode = this.channelGains[k];
      const panNode = this.channelPanners[k];
      const fxSend = this.channelFxSends[k];
      if (!gainNode || !panNode) return;

      const blockedByNoMusic =
        this.config.noMusic && (k === 'oud' || k === 'strings' || k === 'bass');
      const active = !blockedByNoMusic && !ch.muted && (!anySolo || ch.solo);
      const targetGain = active ? (ch.volume / 100) * 0.92 : 0;
      gainNode.gain.setTargetAtTime(targetGain, now, 0.02);

      const widthScale = Math.max(0, Math.min(1.25, (this.config.stereoWidth / 100) * 1.15));
      const panVal = Math.max(-1, Math.min(1, (ch.pan / 100) * widthScale));
      panNode.pan.setTargetAtTime(panVal, now, 0.02);

      if (fxSend) {
        const baseSend =
          k === 'lead'
            ? vocalSendScale
            : k === 'bass'
            ? 0.1
            : k === 'daf'
            ? 0.42
            : k === 'claps'
            ? 0.72
            : 0.82;
        fxSend.gain.setTargetAtTime(baseSend, now, 0.03);
      }
    });

    // Live Gulf Vocal Backing Chorus Bus Controls
    if (this.activeChorusGain) {
      const cMode = this.config.gulfChorusMode || 'off';
      const cLevel = Math.max(0, Math.min(100, this.config.gulfChorusLevel ?? 58)) / 100;
      const modeScale =
        cMode === 'off' ? 0 : cMode === 'ardah_chant' ? 0.72 : cMode === 'raddat' ? 0.58 : 0.48;
      this.activeChorusGain.gain.setTargetAtTime(cLevel * modeScale, now, 0.03);
    }
    if (this.activeChorusPanL && this.activeChorusPanR) {
      const spread = Math.max(0.2, Math.min(0.95, ((this.config.gulfChorusSpread ?? 80) / 100) * 0.92));
      this.activeChorusPanL.pan.setTargetAtTime(-spread, now, 0.03);
      this.activeChorusPanR.pan.setTargetAtTime(spread, now, 0.03);
    }

    // 3-Band Mastering EQ
    if (this.eqLow) this.eqLow.gain.setTargetAtTime(this.config.eqLowDb, now, 0.03);
    if (this.eqMid) this.eqMid.gain.setTargetAtTime(this.config.eqMidDb, now, 0.03);
    if (this.eqHigh) this.eqHigh.gain.setTargetAtTime(this.config.eqHighDb, now, 0.03);

    // Advanced Reverb Parameters
    const irSig = `${this.config.reverbType}_${Math.round((this.config.reverbDecaySec || 2.8) * 5)}`;
    if (this.reverbNode && irSig !== this.lastIrSignature) {
      this.reverbNode.buffer = this.createAcousticImpulse(
        this.ctx,
        this.config.reverbType,
        this.config.reverbDecaySec
      );
      this.lastIrSignature = irSig;
    }

    if (this.reverbPreDelay) {
      const preDelaySec = Math.max(0, Math.min(0.15, (this.config.reverbPreDelayMs ?? 35) / 1000));
      this.reverbPreDelay.delayTime.setTargetAtTime(preDelaySec, now, 0.03);
    }
    if (this.reverbLowCut) {
      const lowCut = Math.max(60, Math.min(600, this.config.reverbLowCutHz ?? 180));
      this.reverbLowCut.frequency.setTargetAtTime(lowCut, now, 0.03);
    }
    if (this.reverbDamping) {
      const damp = Math.max(1200, Math.min(10000, this.config.reverbDampingHz ?? 4600));
      this.reverbDamping.frequency.setTargetAtTime(damp, now, 0.03);
    }
    if (this.reverbGain) {
      const wet = Math.max(0, Math.min(100, this.config.reverb ?? 42)) / 100;
      this.reverbGain.gain.setTargetAtTime(wet * 0.58, now, 0.03);
    }
    if (this.shimmerGain) {
      const wet = Math.max(0, Math.min(100, this.config.reverb ?? 42)) / 100;
      const shim = Math.max(0, Math.min(100, this.config.reverbShimmer ?? 22)) / 100;
      this.shimmerGain.gain.setTargetAtTime(wet * shim * 0.26, now, 0.04);
    }

    // Advanced Stereo / Ping-Pong / Tape / Slapback Echo Parameters
    if (
      this.delayLeft &&
      this.delayRight &&
      this.delayToneL &&
      this.delayToneR &&
      this.echoReturnGain &&
      this.echoFeedbackL &&
      this.echoFeedbackR &&
      this.echoPingPongCross &&
      this.echoStereoRightIn &&
      this.echoPanL &&
      this.echoPanR &&
      this.tapeDriveGain
    ) {
      const beatDur = 60 / Math.max(65, Math.min(155, this.config.bpm));
      const syncMult = getSyncMultiplier(this.config.echoSync || '3/16');
      const mode = this.config.echoMode || 'ping_pong';
      const rawFeedback = Math.max(0, Math.min(72, this.config.echoFeedback ?? 32)) / 100;
      const toneHz = Math.max(1000, Math.min(8000, this.config.echoToneHz ?? 3400));
      const echoWet = Math.max(0, Math.min(100, this.config.echo ?? 25)) / 100;

      let timeL = Math.min(1.6, beatDur * syncMult);
      let timeR = timeL;
      let fbL = rawFeedback * 0.82;
      let fbR = 0;
      let crossGain = 0;
      let rightIn = 0;
      let panSpread = Math.max(0.35, Math.min(0.95, (this.config.stereoWidth / 100) * 0.92));
      let effectiveTone = toneHz;
      let tapeDrive = 0.85;

      if (mode === 'ping_pong') {
        crossGain = 0.92;
        rightIn = 0.0;
        fbL = rawFeedback * 0.78;
        fbR = 0.0;
      } else if (mode === 'stereo') {
        crossGain = 0.0;
        rightIn = 1.0;
        timeR = Math.min(1.65, timeL * 1.07);
        fbL = rawFeedback * 0.65;
        fbR = rawFeedback * 0.65;
      } else if (mode === 'slapback') {
        timeL = 0.095;
        timeR = 0.118;
        crossGain = 0.0;
        rightIn = 1.0;
        fbL = Math.min(0.22, rawFeedback * 0.32);
        fbR = Math.min(0.22, rawFeedback * 0.32);
        panSpread *= 0.65;
      } else if (mode === 'tape_warm') {
        crossGain = 0.35;
        rightIn = 0.75;
        timeR = Math.min(1.65, timeL * 1.04);
        fbL = rawFeedback * 0.72;
        fbR = rawFeedback * 0.58;
        effectiveTone = Math.min(toneHz, 2600);
        tapeDrive = 1.35;
      }

      this.delayLeft.delayTime.setTargetAtTime(timeL, now, 0.04);
      this.delayRight.delayTime.setTargetAtTime(timeR, now, 0.04);
      this.delayToneL.frequency.setTargetAtTime(effectiveTone, now, 0.03);
      this.delayToneR.frequency.setTargetAtTime(effectiveTone, now, 0.03);
      this.echoPingPongCross.gain.setTargetAtTime(crossGain, now, 0.03);
      this.echoStereoRightIn.gain.setTargetAtTime(rightIn, now, 0.03);
      this.echoFeedbackL.gain.setTargetAtTime(Math.min(0.68, fbL), now, 0.03);
      this.echoFeedbackR.gain.setTargetAtTime(Math.min(0.68, fbR), now, 0.03);
      this.echoPanL.pan.setTargetAtTime(-panSpread, now, 0.03);
      this.echoPanR.pan.setTargetAtTime(panSpread, now, 0.03);
      this.tapeDriveGain.gain.setTargetAtTime(tapeDrive, now, 0.03);
      this.echoReturnGain.gain.setTargetAtTime(echoWet * 0.36, now, 0.03);
    }
  }

  public start(fromSec?: number) {
    const ctx = this.ensureContext();
    if (this.isPlaying) this.stop();

    const startOffset = Math.max(
      this.config.trimStartSec || 0,
      fromSec ?? this.config.trimStartSec ?? 0
    );
    this.elapsedSec = startOffset;
    const stepDur = 60 / Math.max(65, Math.min(155, this.config.bpm)) / 4;
    this.currentStep = Math.floor(startOffset / stepDur);
    this.playbackStartCtxTime = ctx.currentTime - startOffset;
    this.nextStepTime = ctx.currentTime + 0.04;
    this.isPlaying = true;

    this.applyMixAndEffects();

    // Launch real Gemini vocal track synchronized on Track 1 if loaded & not bypassed for A/B listening
    if (this.vocalBuffer && !this.config.vocalBypass && this.channelGains.lead) {
      const src = ctx.createBufferSource();
      src.buffer = this.vocalBuffer;

      const vocalHpf = ctx.createBiquadFilter();
      vocalHpf.type = 'highpass';
      vocalHpf.frequency.value = 95;

      const vocalPresence = ctx.createBiquadFilter();
      vocalPresence.type = 'peaking';
      vocalPresence.frequency.value = 2800;
      vocalPresence.Q.value = 1.1;
      vocalPresence.gain.value = 3.5;

      const balRatio = Math.max(0.4, Math.min(1.3, (this.config.vocalBalance ?? 82) / 72));
      const vocalBoost = ctx.createGain();
      vocalBoost.gain.value = 1.45 * balRatio;

      src.connect(vocalHpf);
      vocalHpf.connect(vocalPresence);
      vocalPresence.connect(vocalBoost);
      vocalBoost.connect(this.channelGains.lead);

      // Optional subtle stereo doubling / double-tracking width layer
      const perf = this.config.vocalPerformanceType || 'solo';
      if (perf === 'stereo_doubling' || perf === 'double_tracking') {
        const dblDelay = ctx.createDelay(0.12);
        dblDelay.delayTime.value = perf === 'double_tracking' ? 0.028 : 0.016;
        const dblPan = ctx.createStereoPanner();
        dblPan.pan.value = perf === 'double_tracking' ? 0.38 : 0.55;
        const dblGain = ctx.createGain();
        dblGain.gain.value = perf === 'double_tracking' ? 0.45 : 0.34;
        vocalPresence.connect(dblDelay);
        dblDelay.connect(dblPan);
        dblPan.connect(dblGain);
        dblGain.connect(this.channelGains.lead);
      }

      // Dedicated Multi-Voice Stereo Gulf Backing Chorus Bus on Loaded Artist Vocal
      const chorusMode = this.config.gulfChorusMode || 'off';
      const chorusLevel = Math.max(0, Math.min(100, this.config.gulfChorusLevel ?? 58)) / 100;
      const chorusSpread = Math.max(0.2, Math.min(0.95, ((this.config.gulfChorusSpread ?? 80) / 100) * 0.92));
      if (chorusMode !== 'off' && chorusLevel > 0.01) {
        const chorusBus = ctx.createGain();
        const modeScale = chorusMode === 'ardah_chant' ? 0.72 : chorusMode === 'raddat' ? 0.58 : 0.48;
        chorusBus.gain.value = chorusLevel * modeScale;
        this.activeChorusGain = chorusBus;

        // Warm backing choir vocal formant filter so backing singers sit gracefully behind lead
        const choirFilter = ctx.createBiquadFilter();
        choirFilter.type = 'lowpass';
        choirFilter.frequency.value = chorusMode === 'ardah_chant' ? 3200 : 2500;

        // Left & Right micro-delayed, gently pitch-drifted ensemble voices
        const leftDelay = ctx.createDelay(0.25);
        leftDelay.delayTime.value = chorusMode === 'raddat' ? 0.052 : 0.022;
        const rightDelay = ctx.createDelay(0.25);
        rightDelay.delayTime.value = chorusMode === 'raddat' ? 0.078 : 0.036;

        const lfoL = ctx.createOscillator();
        const lfoLGain = ctx.createGain();
        lfoL.frequency.value = 0.46;
        lfoLGain.gain.value = 0.0028;
        lfoL.connect(lfoLGain);
        lfoLGain.connect(leftDelay.delayTime);

        const lfoR = ctx.createOscillator();
        const lfoRGain = ctx.createGain();
        lfoR.frequency.value = 0.63;
        lfoRGain.gain.value = 0.0032;
        lfoR.connect(lfoRGain);
        lfoRGain.connect(rightDelay.delayTime);

        const panL = ctx.createStereoPanner();
        panL.pan.value = -chorusSpread;
        const panR = ctx.createStereoPanner();
        panR.pan.value = chorusSpread;
        this.activeChorusPanL = panL;
        this.activeChorusPanR = panR;

        vocalPresence.connect(choirFilter);
        choirFilter.connect(leftDelay);
        choirFilter.connect(rightDelay);
        leftDelay.connect(panL);
        rightDelay.connect(panR);
        panL.connect(chorusBus);
        panR.connect(chorusBus);
        chorusBus.connect(this.channelGains.lead);
        if (this.fxSendBus) {
          const choirFxSend = ctx.createGain();
          choirFxSend.gain.value = 0.85;
          chorusBus.connect(choirFxSend);
          choirFxSend.connect(this.fxSendBus);
        }

        lfoL.start();
        lfoR.start();
        this.activeChorusStoppables.push(lfoL, lfoR);
      }

      const entrySec = Math.max(0.1, Math.min(4.0, this.config.vocalEntryDelaySec ?? 0.85));
      const vocalDelay = Math.max(0, entrySec - startOffset);
      const vocalOffset = Math.max(0, startOffset - entrySec);
      if (vocalOffset < this.vocalBuffer.duration) {
        src.start(ctx.currentTime + vocalDelay, vocalOffset);
        this.activeVocalSource = src;
      }
    }

    this.timerId = window.setInterval(() => this.scheduler(), 25);
  }

  public stop() {
    this.stopAudition();
    this.stopActiveChorusNodes();
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.activeVocalSource) {
      try {
        this.activeVocalSource.stop();
      } catch {
        // ignore
      }
      this.activeVocalSource = null;
    }
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private scheduler() {
    if (!this.ctx || !this.isPlaying) return;
    const stepDur = 60 / Math.max(65, Math.min(155, this.config.bpm)) / 4;
    const endBound =
      this.config.trimEndSec > this.config.trimStartSec + 1
        ? Math.min(this.config.durationSec, this.config.trimEndSec)
        : this.config.durationSec;

    while (this.nextStepTime < this.ctx.currentTime + 0.1) {
      const playPosSec = this.nextStepTime - this.playbackStartCtxTime;

      if (playPosSec >= endBound) {
        if (this.loop) {
          this.stop();
          this.start(this.config.trimStartSec || 0);
          return;
        } else {
          this.stop();
          this.onEndedCallback?.();
          return;
        }
      }

      const resolvedSec = resolveSectionAtStep(this.currentStep, this.config.sections);
      this.scheduleStep(this.currentStep, this.nextStepTime, stepDur);
      const uiStep = this.currentStep % 16;
      this.elapsedSec = playPosSec;
      this.onStepCallback?.(
        uiStep,
        Math.min(endBound, Math.max(0, playPosSec)),
        resolvedSec?.section.id ?? null
      );

      this.nextStepTime += stepDur;
      this.currentStep += 1;
    }
  }

  private triggerDafDum(time: number, gainScale = 1.0) {
    if (!this.ctx || !this.channelGains.daf) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(56, time + 0.14);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(0.46 * gainScale, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.26);
    osc.connect(g);
    g.connect(this.channelGains.daf);
    osc.start(time);
    osc.stop(time + 0.28);
  }

  private triggerDafTak(time: number, gainScale = 1.0) {
    if (!this.ctx || !this.channelGains.daf || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, time);
    bp.Q.setValueAtTime(2.0, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24 * gainScale, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.channelGains.daf);
    src.start(time);
    src.stop(time + 0.075);
  }

  private triggerGulfClap(time: number, gainScale = 1.0) {
    if (!this.ctx || !this.channelGains.claps || !this.noiseBuffer) return;
    const offsets = [0, 0.009, 0.019, 0.03];
    offsets.forEach((off, idx) => {
      if (!this.ctx || !this.noiseBuffer || !this.channelGains.claps) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1250, time + off);
      bp.Q.setValueAtTime(1.7, time + off);
      const g = this.ctx.createGain();
      const peak = (idx === 3 ? 0.22 : 0.14) * gainScale;
      g.gain.setValueAtTime(peak, time + off);
      g.gain.exponentialRampToValueAtTime(0.001, time + off + (idx === 3 ? 0.11 : 0.04));
      src.connect(bp);
      bp.connect(g);
      g.connect(this.channelGains.claps);
      src.start(time + off);
      src.stop(time + off + 0.12);
    });
  }

  private scheduleStep(step: number, time: number, stepDur: number) {
    if (!this.ctx) return;
    const cyc = step % 16;
    const scale = STUDIO_MAQAM_SCALES[this.config.maqam] || STUDIO_MAQAM_SCALES.bayati;
    const rootFreq =
      this.config.variant === 'A' ? 146.83 : this.config.variant === 'B' ? 164.81 : 130.81;
    const melody =
      Array.isArray(this.config.melodyPattern) && this.config.melodyPattern.length === 16
        ? this.config.melodyPattern
        : MELODY_PATTERNS[this.config.variant];
    const leadTimbre = this.config.leadTimbre || 'nay';
    const grid = this.config.rhythmGrid;

    // Resolve active Shayla section block (Intro / Verse / Chorus / Outro) & transitions
    const secInfo = resolveSectionAtStep(step, this.config.sections);
    const sec = secInfo?.section ?? null;
    const isLastBar = Boolean(secInfo?.isLastBarOfSection);
    const transitionOut: ShaylaTransitionType = isLastBar && sec ? sec.transitionOut : 'none';
    const energyScale = sec ? Math.max(0.35, Math.min(1.28, (sec.energy || 100) / 100)) : 1.0;

    const stemOn = (k: StemKey): boolean => (sec ? Boolean(sec.activeStems[k]) : true);
    const isDramaticDrop = transitionOut === 'dramatic_pause' && cyc >= 14;
    const isHemistichBreath = Boolean(sec?.hemistichPause) && (cyc === 7 || cyc === 15);
    const isGulfRollFill = transitionOut === 'gulf_roll' && cyc >= 12;
    const isClapPickupFill = transitionOut === 'clap_pickup' && cyc >= 13;

    // Optional crisp metronome on quarter notes
    if (this.metronome && cyc % 4 === 0 && this.masterGain) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(cyc === 0 ? 1150 : 820, time);
      g.gain.setValueAtTime(0.08, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.04);
    }

    // Section Transition Fills (final 3–4 steps of the section's last bar)
    if (isGulfRollFill) {
      const rise = 0.72 + ((cyc - 12) / 3) * 0.45;
      if (cyc === 12 || cyc === 14) {
        this.triggerDafDum(time, energyScale * rise);
      }
      this.triggerDafTak(time, energyScale * rise);
      if (cyc === 15) {
        // Crisp Gulf double-tak pickup launching into next section
        this.triggerDafTak(time + stepDur * 0.5, energyScale * 1.15);
      }
    } else if (isClapPickupFill) {
      const rise = 0.8 + ((cyc - 13) / 2) * 0.35;
      this.triggerGulfClap(time, energyScale * rise);
      if (cyc === 15) {
        this.triggerDafDum(time, energyScale * 1.1);
      }
    } else if (!isDramaticDrop) {
      // 1. Daf Dum (smooth hardware phase-accumulated membrane sweep)
      if (stemOn('daf') && !isHemistichBreath && grid.dum[cyc]) {
        this.triggerDafDum(time, energyScale);
      }

      // 2. Daf Tak (bandpass rim tap)
      if (stemOn('daf') && !isHemistichBreath && grid.tak[cyc]) {
        this.triggerDafTak(time, energyScale);
      }

      // 3. Gulf Claps (4 micro-staggered bandpass bursts — warm organic الصفقة)
      if (stemOn('claps') && !isHemistichBreath && grid.claps[cyc]) {
        this.triggerGulfClap(time, energyScale);
      }
    }

    // 4. Plucked Arabic Oud (tracks custom manual Maqam melody)
    if (!isDramaticDrop && stemOn('oud') && !isHemistichBreath && grid.oud[cyc] && this.channelGains.oud) {
      const deg = melody[cyc] >= 0 ? melody[cyc] : 0;
      const freq = rootFreq * scale[deg % scale.length] * (deg >= 7 ? 2 : 1);

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 2, time);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1650, time);
      lp.frequency.exponentialRampToValueAtTime(340, time + Math.min(0.55, stepDur * 4));
      lp.Q.setValueAtTime(1.1, time);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(0.28 * energyScale, time + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.75, stepDur * 5));

      const g2 = this.ctx.createGain();
      g2.gain.value = 0.25;

      osc1.connect(lp);
      osc2.connect(g2);
      g2.connect(lp);
      lp.connect(g);
      g.connect(this.channelGains.oud);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + 0.78);
      osc2.stop(time + 0.78);
    }

    // 5. Custom Manual Melody Lead (Nay / Oud Lead / Rababa — plays when vocal is absent or bypassed)
    const activeVocalPresent = Boolean(this.vocalBuffer && !this.config.vocalBypass);
    if (!isDramaticDrop && !activeVocalPresent && stemOn('lead') && this.channelGains.lead) {
      const rawDeg = melody[cyc];
      if (rawDeg >= 0) {
        const deg = sec?.melodyOctaveLift && rawDeg <= 4 && cyc % 4 === 0 ? rawDeg + 2 : rawDeg;
        const freq = rootFreq * 2 * scale[deg % scale.length] * (deg >= 7 ? 2 : 1);
        const dur = stepDur * (leadTimbre === 'oud_lead' ? 2.4 : 1.85);

        const osc = this.ctx.createOscillator();
        const vib = this.ctx.createOscillator();
        const vibGain = this.ctx.createGain();
        const toneFilter = this.ctx.createBiquadFilter();

        if (leadTimbre === 'oud_lead') {
          osc.type = 'triangle';
          toneFilter.type = 'lowpass';
          toneFilter.frequency.setValueAtTime(1900, time);
          toneFilter.frequency.exponentialRampToValueAtTime(420, time + dur);
        } else if (leadTimbre === 'rababa') {
          osc.type = 'sawtooth';
          toneFilter.type = 'bandpass';
          toneFilter.frequency.setValueAtTime(freq * 1.5, time);
          toneFilter.Q.setValueAtTime(1.6, time);
        } else {
          osc.type = 'sine';
          toneFilter.type = 'lowpass';
          toneFilter.frequency.setValueAtTime(2600, time);
        }

        osc.frequency.setValueAtTime(freq * 0.988, time);
        osc.frequency.linearRampToValueAtTime(freq, time + 0.035);

        vib.frequency.setValueAtTime(5.2, time);
        vibGain.gain.setValueAtTime(0, time);
        vibGain.gain.linearRampToValueAtTime(freq * 0.004, time + 0.12);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);

        const g = this.ctx.createGain();
        const peakGain = (leadTimbre === 'oud_lead' ? 0.26 : 0.21) * energyScale;
        g.gain.setValueAtTime(0.001, time);
        g.gain.linearRampToValueAtTime(
          peakGain,
          time + (leadTimbre === 'oud_lead' ? 0.008 : 0.045)
        );
        g.gain.setValueAtTime(0.18 * energyScale, time + Math.max(0.05, dur - 0.06));
        g.gain.exponentialRampToValueAtTime(0.001, time + dur);

        osc.connect(toneFilter);
        toneFilter.connect(g);
        g.connect(this.channelGains.lead);
        osc.start(time);
        vib.start(time);
        osc.stop(time + dur + 0.02);
        vib.stop(time + dur + 0.02);
      }
    }

    // 5b. Synthesized Gulf Backing Choir & Maqam Harmony Layer (آهات وردّدات على المقام)
    const cMode = this.config.gulfChorusMode || 'off';
    const cLevel = Math.max(0, Math.min(100, this.config.gulfChorusLevel ?? 58)) / 100;
    const onlyInChorus = Boolean(this.config.gulfChorusOnlyInChorus);
    const sectionAllowsChoir = !onlyInChorus || !sec || sec.kind === 'chorus';
    if (
      !isDramaticDrop &&
      !isHemistichBreath &&
      cMode !== 'off' &&
      cLevel > 0.02 &&
      sectionAllowsChoir &&
      stemOn('lead') &&
      this.channelGains.lead
    ) {
      const rawDeg = melody[cyc];
      // Raddat enters as call-and-response on the second hemistich (steps 8..15);
      // Majlis Choir supports smoothly on even steps; Ardah Chant hits strong pulse beats
      const shouldSing =
        rawDeg >= 0 &&
        (cMode === 'raddat'
          ? cyc >= 8 && cyc % 2 === 0
          : cMode === 'ardah_chant'
          ? cyc % 2 === 0
          : cyc % 4 === 0 || cyc === 10 || cyc === 14);

      if (shouldSing) {
        const interval = this.config.gulfChorusHarmonyInterval || 'fifth';
        const degShift = interval === 'third' ? 2 : interval === 'fifth' ? 4 : 0;
        const harmDeg = rawDeg + degShift;
        const octMult = interval === 'octave' ? 1.0 : harmDeg >= 7 ? 2.0 : 1.0;
        const baseChoirFreq =
          rootFreq *
          (interval === 'octave' ? 2.0 : 1.0) *
          scale[harmDeg % scale.length] *
          octMult;

        const choirDur = stepDur * (cMode === 'majlis_choir' ? 3.2 : cMode === 'ardah_chant' ? 2.1 : 2.5);
        const spread = Math.max(0.25, Math.min(0.95, ((this.config.gulfChorusSpread ?? 80) / 100) * 0.9));
        // Gentle attenuation if a real TTS lead vocal is singing simultaneously so lyrics remain crisp
        const underVocalScale = activeVocalPresent ? 0.56 : 0.92;
        const chorusBoost = sec?.kind === 'chorus' ? 1.2 : 1.0;
        const peak = 0.095 * cLevel * underVocalScale * chorusBoost * energyScale;

        // 2 stereo-spread vocal-formant ensemble voices (micro-detuned -7/+7 cents for real human choir body)
        const voiceOffsets = [
          { detuneCents: -7, pan: -spread, f1: 580, f2: 1180 },
          { detuneCents: 7, pan: spread, f1: 640, f2: 1290 },
        ];

        voiceOffsets.forEach((v) => {
          if (!this.ctx || !this.channelGains.lead) return;
          const vOsc = this.ctx.createOscillator();
          vOsc.type = 'sawtooth';
          vOsc.frequency.setValueAtTime(baseChoirFreq, time);
          vOsc.detune.setValueAtTime(v.detuneCents, time);

          // Dual-formant vowel shaping ("Aah / Ooh" Arabic vocal resonance)
          const form1 = this.ctx.createBiquadFilter();
          form1.type = 'bandpass';
          form1.frequency.setValueAtTime(v.f1, time);
          form1.Q.setValueAtTime(2.8, time);

          const form2 = this.ctx.createBiquadFilter();
          form2.type = 'bandpass';
          form2.frequency.setValueAtTime(v.f2, time);
          form2.Q.setValueAtTime(3.6, time);

          const vGain = this.ctx.createGain();
          vGain.gain.setValueAtTime(0.001, time);
          vGain.gain.linearRampToValueAtTime(peak, time + 0.08);
          vGain.gain.setValueAtTime(peak * 0.85, time + Math.max(0.1, choirDur - 0.12));
          vGain.gain.exponentialRampToValueAtTime(0.001, time + choirDur);

          const vPan = this.ctx.createStereoPanner();
          vPan.pan.setValueAtTime(v.pan, time);

          vOsc.connect(form1);
          vOsc.connect(form2);
          form1.connect(vGain);
          form2.connect(vGain);
          vGain.connect(vPan);
          vPan.connect(this.channelGains.lead);

          vOsc.start(time);
          vOsc.stop(time + choirDur + 0.04);
        });
      }
    }

    // 6. Warm Legato Strings Pad & Deep Sub-Bass (triggered cleanly every full bar)
    if (cyc === 0) {
      const bar = Math.floor(step / 16) % 4;
      const barDur = transitionOut === 'dramatic_pause' ? stepDur * 14 : stepDur * 16;
      const bassMult = bar === 2 ? scale[3] : bar === 3 ? scale[4] : 1.0;

      if (stemOn('bass') && this.channelGains.bass) {
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(rootFreq * 0.5 * bassMult, time);
        bGain.gain.setValueAtTime(0.001, time);
        bGain.gain.linearRampToValueAtTime(0.22 * energyScale, time + 0.12);
        bGain.gain.setValueAtTime(0.2 * energyScale, time + Math.max(0.15, barDur - 0.15));
        bGain.gain.exponentialRampToValueAtTime(0.001, time + barDur + 0.04);
        bOsc.connect(bGain);
        bGain.connect(this.channelGains.bass);
        bOsc.start(time);
        bOsc.stop(time + barDur + 0.05);
      }

      if (stemOn('strings') && this.channelGains.strings) {
        const chordFreqs = [
          rootFreq * 2 * (bar === 2 ? scale[2] : 1.0),
          rootFreq * 2 * scale[4],
        ];
        chordFreqs.forEach((f) => {
          if (!this.ctx || !this.channelGains.strings) return;
          const sOsc = this.ctx.createOscillator();
          const lp = this.ctx.createBiquadFilter();
          const sGain = this.ctx.createGain();
          sOsc.type = 'triangle';
          sOsc.frequency.setValueAtTime(f, time);
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(950, time);
          sGain.gain.setValueAtTime(0.001, time);
          sGain.gain.linearRampToValueAtTime(0.085 * energyScale, time + 0.35);
          sGain.gain.setValueAtTime(0.08 * energyScale, time + Math.max(0.4, barDur - 0.35));
          sGain.gain.exponentialRampToValueAtTime(0.001, time + barDur + 0.05);
          sOsc.connect(lp);
          lp.connect(sGain);
          sGain.connect(this.channelGains.strings);
          sOsc.start(time);
          sOsc.stop(time + barDur + 0.08);
        });
      }
    }
  }
}
