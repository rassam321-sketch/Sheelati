import {
  ArrangementId,
  MusicalStyleId,
  ProducerSpec,
  ProducerStage,
  QuickChoiceChip,
  RhythmEnergyId,
  VocalCharacterId,
  VocalDeliveryId,
  WorkTypeId,
} from './types';

export interface OptionMeta<T extends string> {
  id: T;
  labelAr: string;
  labelEn: string;
  hintAr: string;
}

export const WORK_TYPES: OptionMeta<WorkTypeId>[] = [
  { id: 'shayla', labelAr: 'شيلة', labelEn: 'Saudi Shayla', hintAr: 'أداء شيلات سعودية وخليجية أصيلة' },
  { id: 'ardah_janoubiya', labelAr: 'عرضة جنوبية', labelEn: 'Southern Saudi Ardah', hintAr: 'إيقاع الزير والطبول الجنوبية والأداء الجماعي' },
  { id: 'ardah_najdiya', labelAr: 'عرضة نجدية', labelEn: 'Najdi Ardah', hintAr: 'طبول التخمير والتثليث وأداء الفخر النجدي' },
  { id: 'samri', labelAr: 'سامري', labelEn: 'Samri Folk', hintAr: 'طيران السامري والإيقاع النجدي التراثي' },
  { id: 'zaffa', labelAr: 'زفة أفراح', labelEn: 'Gulf Wedding Zaffa', hintAr: 'زفات فخمة للعرسان أو دخول العروس' },
  { id: 'song', labelAr: 'أغنية', labelEn: 'Arabic / Khaleeji Song', hintAr: 'أغنية متكاملة بلحن وتوزيع موسيقي كامل' },
  { id: 'shayla_energetic', labelAr: 'شيلة حماسية', labelEn: 'Energetic Shayla', hintAr: 'إيقاع قوي ونبرة حماسية مهيبة' },
  { id: 'shayla_praise', labelAr: 'شيلة مدح', labelEn: 'Praise & Pride Shayla', hintAr: 'مدح وفخر بجزالة شعرية وحضور قوي' },
  { id: 'shayla_national', labelAr: 'شيلة وطنية', labelEn: 'National Shayla', hintAr: 'اعتزاز وطني وكورال جماعي فخم' },
  { id: 'song_romantic', labelAr: 'أغنية رومانسية', labelEn: 'Romantic Song', hintAr: 'إحساس دافئ ولحن عاطفي راقٍ' },
  { id: 'folk_other', labelAr: 'لون شعبي آخر', labelEn: 'Other Regional Folk', hintAr: 'خبيتي، مجرور، دحة، أو لون شعبي محدد' },
];

export const MUSICAL_STYLES: OptionMeta<MusicalStyleId>[] = [
  { id: 'najdi_authentic', labelAr: 'نجدي أصيل', labelEn: 'Authentic Najdi', hintAr: 'هوية نجدية أصيلة بإيقاع متزن وجزل' },
  { id: 'hijazi', labelAr: 'حجازي', labelEn: 'Hijazi Traditional', hintAr: 'روح حجازية ومزمار أو مجرور وإيقاع راقٍ' },
  { id: 'janoubi_asiri', labelAr: 'جنوبي عسيري', labelEn: 'Southern Asiri / Janoubi', hintAr: 'طابع عسيري وجنوبي أصيل مع الزير والصفوف' },
  { id: 'yemeni', labelAr: 'يمني', labelEn: 'Yemeni Folk & Tarab', hintAr: 'لون يمني طربي وإيقاع برع أو شرح أصيل' },
  { id: 'khaleeji_modern', labelAr: 'خليجي حديث', labelEn: 'Modern Khaleeji', hintAr: 'توزيع خليجي معاصر بعود ووتريات وإيقاع مصقول' },
  { id: 'samri', labelAr: 'سامري', labelEn: 'Traditional Samri', hintAr: 'إيقاع السامري بالطيران والصفوف والردّات' },
  { id: 'ardah_janoubiya', labelAr: 'عرضة جنوبية', labelEn: 'Southern Ardah', hintAr: 'الزير والطبول الجنوبية التقليدية دون آلات دخيلة' },
  { id: 'ardah_najdiya', labelAr: 'عرضة نجدية', labelEn: 'Najdi Ardah', hintAr: 'طبول العرضة النجدية الرصينة والأداء المهيب' },
  { id: 'folk_traditional', labelAr: 'إيقاع شعبي تقليدي', labelEn: 'Traditional Folk Groove', hintAr: 'طابع شعبي سعودي وخليجي أصيل' },
  { id: 'heritage_modern_fusion', labelAr: 'مزيج حديث وتراثي', labelEn: 'Modern & Heritage Fusion', hintAr: 'جسر متوازن بين الأصالة والإنتاج الحديث' },
];

export const RHYTHM_ENERGIES: Array<OptionMeta<RhythmEnergyId> & { bpmDefault: number; bpmRange: [number, number] }> = [
  { id: 'calm_romantic', labelAr: 'هادئ ورومانسي', labelEn: 'Calm & Romantic', hintAr: 'إحساس ناعم ومساحة تنفس هادئة', bpmDefault: 78, bpmRange: [68, 86] },
  { id: 'medium_balanced', labelAr: 'متوسط ومتوازن', labelEn: 'Medium & Balanced', hintAr: 'حركة موزونة ومريحة للأذن', bpmDefault: 96, bpmRange: [88, 106] },
  { id: 'energetic', labelAr: 'حماسي', labelEn: 'Energetic & Uplifting', hintAr: 'دفع إيقاعي واضح وطاقة حية', bpmDefault: 112, bpmRange: [104, 122] },
  { id: 'high_energy', labelAr: 'شديد الحماس', labelEn: 'High Energy & Intense', hintAr: 'قوة إيقاعية متصاعدة وأداء حاد', bpmDefault: 126, bpmRange: [118, 138] },
  { id: 'luxurious_majestic', labelAr: 'فخم ومهيب', labelEn: 'Luxurious & Majestic', hintAr: 'وقار وفخامة للمناسبات والزفات والفخر', bpmDefault: 92, bpmRange: [82, 102] },
  { id: 'fast_rhythmic', labelAr: 'سريع وإيقاعي', labelEn: 'Fast & Percussive', hintAr: 'إيقاع راقص متسارع واضح النبض', bpmDefault: 124, bpmRange: [114, 136] },
];

export const VOCAL_CHARACTERS: OptionMeta<VocalCharacterId>[] = [
  { id: 'male_booming', labelAr: 'صوت رجالي جهوري', labelEn: 'Deep Booming Male Baritone', hintAr: 'رخيم وفخم وحاضر بقوة' },
  { id: 'male_warm', labelAr: 'صوت رجالي دافئ', labelEn: 'Warm Expressive Male Tenor', hintAr: 'عذب ودافئ وواضح الإحساس' },
  { id: 'male_folk_strong', labelAr: 'صوت رجالي شعبي قوي', labelEn: 'Powerful Authentic Folk Male Voice', hintAr: 'نبرة شعبية أصيلة حماسية' },
  { id: 'female_expressive', labelAr: 'صوت نسائي معبّر', labelEn: 'Expressive Arabic Female Soprano/Mezzo', hintAr: 'مناسب للأغاني والزفات النسائية' },
];

export const VOCAL_DELIVERIES: OptionMeta<VocalDeliveryId>[] = [
  { id: 'solo_lead', labelAr: 'غناء فردي', labelEn: 'Solo Lead Vocal', hintAr: 'مغنٍ رئيسي واحد طوال العمل' },
  { id: 'group_chorus', labelAr: 'غناء جماعي', labelEn: 'Group Ensemble Chorus', hintAr: 'صفوف وأصوات جماعية متناغمة' },
  { id: 'lead_with_raddat', labelAr: 'مغنٍ رئيسي مع ردّات جماعية', labelEn: 'Lead Vocalist with Group Call-and-Response (Raddat)', hintAr: 'مغنٍ يقود الأبيات والصفوف ترد عليه' },
  { id: 'traditional_folk_chant', labelAr: 'أداء شعبي تقليدي', labelEn: 'Traditional Authentic Folk Chant Performance', hintAr: 'أداء تراثي أصيل بنبض الصفوف' },
];

export const ARRANGEMENTS: OptionMeta<ArrangementId>[] = [
  { id: 'ardah_traditional_drums', labelAr: 'طبول عرضة تقليدية فقط', labelEn: 'Traditional Ardah Drums Only (Al-Zeer & Frame Drums)', hintAr: 'الزير وطبول العرضة فقط بدون آلات عصرية' },
  { id: 'drums_daf_only', labelAr: 'طبول ودفوف فقط', labelEn: 'Traditional Drums & Daf Percussion Only', hintAr: 'إيقاع نقي من الدفوف والطبول بدون آلات وترية' },
  { id: 'samri_percussion', labelAr: 'إيقاعات سامري', labelEn: 'Authentic Samri Tiran & Handclaps', hintAr: 'طيران السامري وصفقة شعبية مع عود خفيف' },
  { id: 'full_folk_band', labelAr: 'توزيع شعبي كامل', labelEn: 'Full Traditional Saudi Folk Arrangement', hintAr: 'إيقاعات شعبية وعود وربابة أو ناي متناسق' },
  { id: 'khaleeji_modern_full', labelAr: 'توزيع خليجي حديث', labelEn: 'Modern Khaleeji Studio Production', hintAr: 'عود، وتريات دافئة، باص متوازن وإيقاع خليجي' },
  { id: 'conservative_heritage', labelAr: 'تراثي محافظ', labelEn: 'Conservative Heritage Arrangement', hintAr: 'توزيع محافظ هادئ يحترم الهوية التراثية' },
];

// WorkType -> Compatible Musical Styles (ordered by best fit)
const WORK_TO_STYLES: Record<WorkTypeId, MusicalStyleId[]> = {
  ardah_janoubiya: ['ardah_janoubiya', 'janoubi_asiri', 'folk_traditional'],
  ardah_najdiya: ['ardah_najdiya', 'najdi_authentic', 'folk_traditional'],
  samri: ['samri', 'najdi_authentic', 'folk_traditional'],
  shayla: ['najdi_authentic', 'janoubi_asiri', 'hijazi', 'khaleeji_modern', 'heritage_modern_fusion', 'folk_traditional'],
  shayla_energetic: ['najdi_authentic', 'ardah_janoubiya', 'ardah_najdiya', 'janoubi_asiri', 'heritage_modern_fusion'],
  shayla_praise: ['najdi_authentic', 'ardah_najdiya', 'ardah_janoubiya', 'heritage_modern_fusion', 'hijazi'],
  shayla_national: ['ardah_najdiya', 'najdi_authentic', 'ardah_janoubiya', 'heritage_modern_fusion'],
  zaffa: ['hijazi', 'najdi_authentic', 'khaleeji_modern', 'heritage_modern_fusion', 'folk_traditional'],
  song: ['khaleeji_modern', 'najdi_authentic', 'hijazi', 'yemeni', 'heritage_modern_fusion', 'samri'],
  song_romantic: ['khaleeji_modern', 'hijazi', 'najdi_authentic', 'yemeni', 'heritage_modern_fusion'],
  folk_other: ['folk_traditional', 'janoubi_asiri', 'hijazi', 'yemeni', 'samri', 'najdi_authentic'],
};

// MusicalStyle -> Compatible Rhythm & Energy options (prevents illogical pairings)
const STYLE_TO_ENERGIES: Record<MusicalStyleId, RhythmEnergyId[]> = {
  ardah_janoubiya: ['energetic', 'high_energy', 'fast_rhythmic', 'luxurious_majestic'],
  ardah_najdiya: ['luxurious_majestic', 'energetic', 'high_energy', 'medium_balanced'],
  samri: ['medium_balanced', 'energetic', 'fast_rhythmic', 'calm_romantic'],
  janoubi_asiri: ['energetic', 'high_energy', 'fast_rhythmic', 'medium_balanced'],
  najdi_authentic: ['medium_balanced', 'energetic', 'luxurious_majestic', 'high_energy', 'calm_romantic'],
  hijazi: ['luxurious_majestic', 'medium_balanced', 'energetic', 'calm_romantic', 'fast_rhythmic'],
  yemeni: ['medium_balanced', 'fast_rhythmic', 'energetic', 'calm_romantic'],
  khaleeji_modern: ['calm_romantic', 'medium_balanced', 'luxurious_majestic', 'energetic', 'fast_rhythmic'],
  folk_traditional: ['energetic', 'fast_rhythmic', 'medium_balanced', 'high_energy', 'luxurious_majestic'],
  heritage_modern_fusion: ['luxurious_majestic', 'energetic', 'medium_balanced', 'high_energy', 'calm_romantic'],
};

// MusicalStyle -> Compatible Arrangements
const STYLE_TO_ARRANGEMENTS: Record<MusicalStyleId, ArrangementId[]> = {
  ardah_janoubiya: ['ardah_traditional_drums', 'drums_daf_only', 'full_folk_band'],
  ardah_najdiya: ['ardah_traditional_drums', 'drums_daf_only', 'conservative_heritage'],
  samri: ['samri_percussion', 'drums_daf_only', 'full_folk_band', 'conservative_heritage'],
  janoubi_asiri: ['ardah_traditional_drums', 'drums_daf_only', 'full_folk_band', 'conservative_heritage'],
  najdi_authentic: ['drums_daf_only', 'full_folk_band', 'conservative_heritage', 'khaleeji_modern_full'],
  hijazi: ['full_folk_band', 'drums_daf_only', 'khaleeji_modern_full', 'conservative_heritage'],
  yemeni: ['full_folk_band', 'khaleeji_modern_full', 'conservative_heritage'],
  khaleeji_modern: ['khaleeji_modern_full', 'full_folk_band', 'conservative_heritage', 'drums_daf_only'],
  folk_traditional: ['full_folk_band', 'drums_daf_only', 'samri_percussion', 'ardah_traditional_drums'],
  heritage_modern_fusion: ['khaleeji_modern_full', 'full_folk_band', 'conservative_heritage'],
};

const STYLE_DEFAULT_DIALECT: Record<MusicalStyleId, string> = {
  ardah_janoubiya: 'جنوبية عسيرية سعودية',
  ardah_najdiya: 'نجدية سعودية',
  samri: 'نجدية سعودية',
  janoubi_asiri: 'جنوبية سعودية',
  najdi_authentic: 'نجدية سعودية',
  hijazi: 'حجازية سعودية',
  yemeni: 'يمنية أصيلة',
  khaleeji_modern: 'خليجية سعودية',
  folk_traditional: 'سعودية شعبية',
  heritage_modern_fusion: 'سعودية خليجية',
};

export function createInitialProducerSpec(userPrefs?: {
  defaultDialect?: string;
  preferredStyle?: MusicalStyleId;
  preferredVocalCharacter?: VocalCharacterId;
  excludedInstruments?: string[];
}): ProducerSpec {
  return {
    title: '',
    dialect: userPrefs?.defaultDialect || undefined,
    includedInstruments: [],
    excludedInstruments: userPrefs?.excludedInstruments ? [...userPrefs.excludedInstruments] : [],
    pronunciationRules: [],
    lyricsStatus: 'missing',
    rawLyrics: '',
    approvedLyrics: '',
    durationSec: 120,
    introStyle: 'مقدمة موسيقية قصيرة تمهّد لدخول الغناء',
    chorusEmphasis: 'لازمة متكررة واضحة ومميزة',
    raddatEnabled: false,
    outroStyle: 'خاتمة متدرجة فخمة',
    vocalClarity: 'studio_front',
    preferredFormat: 'mp3',
    skippedStages: [],
  };
}

export function getCompatibleStylesForWork(workType?: WorkTypeId): OptionMeta<MusicalStyleId>[] {
  if (!workType) return MUSICAL_STYLES;
  const ids = WORK_TO_STYLES[workType] || MUSICAL_STYLES.map((s) => s.id);
  return ids.map((id) => MUSICAL_STYLES.find((s) => s.id === id)!).filter(Boolean);
}

export function getCompatibleEnergiesForStyle(
  style?: MusicalStyleId,
  workType?: WorkTypeId
): Array<OptionMeta<RhythmEnergyId> & { bpmDefault: number; bpmRange: [number, number] }> {
  if (workType === 'song_romantic') {
    return RHYTHM_ENERGIES.filter((e) => ['calm_romantic', 'medium_balanced', 'luxurious_majestic'].includes(e.id));
  }
  if (!style) return RHYTHM_ENERGIES;
  const ids = STYLE_TO_ENERGIES[style] || RHYTHM_ENERGIES.map((e) => e.id);
  return ids.map((id) => RHYTHM_ENERGIES.find((e) => e.id === id)!).filter(Boolean);
}

export function getCompatibleArrangementsForStyle(style?: MusicalStyleId): OptionMeta<ArrangementId>[] {
  if (!style) return ARRANGEMENTS;
  const ids = STYLE_TO_ARRANGEMENTS[style] || ARRANGEMENTS.map((a) => a.id);
  return ids.map((id) => ARRANGEMENTS.find((a) => a.id === id)!).filter(Boolean);
}

export function getCompatibleVocalCharacters(workType?: WorkTypeId): OptionMeta<VocalCharacterId>[] {
  if (workType === 'ardah_janoubiya' || workType === 'ardah_najdiya') {
    return VOCAL_CHARACTERS.filter((v) => v.id !== 'female_expressive');
  }
  return VOCAL_CHARACTERS;
}

export interface CompatibilityValidationResult {
  spec: ProducerSpec;
  warningsAr: string[];
}

/**
 * MusicPreferenceManager: merges inferred updates, enforces Gulf musical compatibility,
 * applies smart defaults for tightly-coupled regional genres (e.g., Southern Ardah),
 * and calculates exact BPM bounds.
 */
export function mergeAndValidatePreferences(
  current: ProducerSpec,
  patch: Partial<ProducerSpec>
): CompatibilityValidationResult {
  const warningsAr: string[] = [];

  const rawRules =
    Array.isArray(patch.pronunciationRules)
      ? patch.pronunciationRules
      : Array.isArray(current.pronunciationRules)
      ? current.pronunciationRules
      : [];

  const sanitizedPronunciationRules = rawRules
    .filter(
      (r): r is NonNullable<ProducerSpec['pronunciationRules']>[number] =>
        Boolean(r && typeof r.word === 'string' && typeof r.phoneticHint === 'string')
    )
    .map((r, idx) => ({
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 48) : `pr_${idx + 1}`,
      word: r.word.trim().slice(0, 60),
      phoneticHint: r.phoneticHint.trim().slice(0, 140),
      noteAr: typeof r.noteAr === 'string' && r.noteAr.trim() ? r.noteAr.trim().slice(0, 140) : undefined,
    }))
    .filter((r) => r.word.length > 0 && r.phoneticHint.length > 0)
    .slice(0, 16);

  const merged: ProducerSpec = {
    ...current,
    ...patch,
    includedInstruments: Array.from(
      new Set([...(current.includedInstruments || []), ...(patch.includedInstruments || [])].map((s) => s.trim()).filter(Boolean))
    ).slice(0, 12),
    excludedInstruments: Array.from(
      new Set([...(current.excludedInstruments || []), ...(patch.excludedInstruments || [])].map((s) => s.trim()).filter(Boolean))
    ).slice(0, 12),
    pronunciationRules: sanitizedPronunciationRules,
    skippedStages: Array.from(
      new Set([...(current.skippedStages || []), ...(patch.skippedStages || [])])
    ),
  };

  // Auto-link strongly bound heritage work types to their exact musical style if style wasn't explicitly set
  if (merged.workType === 'ardah_janoubiya' && !merged.musicalStyle) {
    merged.musicalStyle = 'ardah_janoubiya';
  } else if (merged.workType === 'ardah_najdiya' && !merged.musicalStyle) {
    merged.musicalStyle = 'ardah_najdiya';
  } else if (merged.workType === 'samri' && !merged.musicalStyle) {
    merged.musicalStyle = 'samri';
  } else if (merged.workType === 'song_romantic' && !merged.musicalStyle) {
    merged.musicalStyle = 'khaleeji_modern';
  }

  // Auto-set dialect from musicalStyle when not specified
  if (merged.musicalStyle && !merged.dialect) {
    merged.dialect = STYLE_DEFAULT_DIALECT[merged.musicalStyle];
  }

  // Auto-enable Raddat flag when vocal delivery includes group responses
  if (merged.vocalDelivery === 'lead_with_raddat' || merged.vocalDelivery === 'group_chorus') {
    merged.raddatEnabled = true;
  }

  // Enforce Rhythm & Energy compatibility with selected Musical Style
  if (merged.musicalStyle && merged.rhythmEnergy) {
    const allowedEnergies = STYLE_TO_ENERGIES[merged.musicalStyle];
    if (allowedEnergies && !allowedEnergies.includes(merged.rhythmEnergy)) {
      const recommended = allowedEnergies[0];
      const recMeta = RHYTHM_ENERGIES.find((e) => e.id === recommended);
      const styleMeta = MUSICAL_STYLES.find((s) => s.id === merged.musicalStyle);
      warningsAr.push(
        `تم ضبط الإيقاع تلقائياً إلى «${recMeta?.labelAr || recommended}» ليتوافق موسيقياً مع هوية «${styleMeta?.labelAr || merged.musicalStyle}» ويحافظ على أصالة اللون.`
      );
      merged.rhythmEnergy = recommended;
    }
  }

  // Compute smart BPM target from rhythmEnergy + musicalStyle
  if (merged.rhythmEnergy) {
    const energyMeta = RHYTHM_ENERGIES.find((e) => e.id === merged.rhythmEnergy);
    if (energyMeta) {
      if (!merged.bpmTarget || merged.bpmTarget < energyMeta.bpmRange[0] || merged.bpmTarget > energyMeta.bpmRange[1]) {
        merged.bpmTarget = energyMeta.bpmDefault;
      }
    }
  }

  // Keep excluded instruments out of included instruments
  if (merged.excludedInstruments.length > 0) {
    const excludedLower = new Set(merged.excludedInstruments.map((i) => i.toLowerCase()));
    merged.includedInstruments = merged.includedInstruments.filter(
      (i) => !excludedLower.has(i.toLowerCase())
    );
  }

  // Clamp duration safely to Lyria 4 limits (45s..300s)
  merged.durationSec = Math.max(45, Math.min(300, Math.round(Number(merged.durationSec) || 120)));

  return { spec: merged, warningsAr };
}

/**
 * Determines the single next missing stage in the 7-stage progressive flow,
 * automatically skipping stages already inferred from freeform conversation.
 */
export function determineNextStage(spec: ProducerSpec): ProducerStage {
  const skipped = new Set(spec.skippedStages || []);

  if (!spec.workType) return 'work_type';
  if (spec.lyricsStatus !== 'approved') return 'lyrics';
  if (!spec.musicalStyle) return 'musical_style';
  if (!spec.rhythmEnergy) return 'rhythm_energy';
  if (!spec.vocalCharacter || !spec.vocalDelivery) return 'vocal_performance';
  if (!spec.arrangement) return 'arrangement';
  if (!skipped.has('extra_details')) return 'extra_details';
  return 'review';
}

export function getStageProgressInfo(spec: ProducerSpec): {
  completedCount: number;
  totalCoreStages: number;
  percent: number;
  currentStage: ProducerStage;
  readyForReview: boolean;
} {
  const checks = [
    Boolean(spec.workType),
    spec.lyricsStatus === 'approved',
    Boolean(spec.musicalStyle),
    Boolean(spec.rhythmEnergy),
    Boolean(spec.vocalCharacter && spec.vocalDelivery),
    Boolean(spec.arrangement),
  ];
  const completedCount = checks.filter(Boolean).length;
  const currentStage = determineNextStage(spec);
  return {
    completedCount,
    totalCoreStages: 6,
    percent: Math.round((completedCount / 6) * 100),
    currentStage,
    readyForReview: completedCount === 6,
  };
}

export function getQuickChipsForStage(stage: ProducerStage, spec: ProducerSpec): QuickChoiceChip[] {
  switch (stage) {
    case 'work_type':
      return [
        { id: 'wt_shayla', labelAr: 'شيلة', value: 'أبي شيلة سعودية', field: 'workType' },
        { id: 'wt_ardah_j', labelAr: 'عرضة جنوبية', value: 'أبي عرضة جنوبية أصيلة', field: 'workType' },
        { id: 'wt_ardah_n', labelAr: 'عرضة نجدية', value: 'أبي عرضة نجدية فخمة', field: 'workType' },
        { id: 'wt_samri', labelAr: 'سامري', value: 'أبي سامري تراثي', field: 'workType' },
        { id: 'wt_zaffa', labelAr: 'زفة أفراح', value: 'أبي زفة أفراح فخمة', field: 'workType' },
        { id: 'wt_song', labelAr: 'أغنية خليجية', value: 'أبي أغنية خليجية', field: 'workType' },
        { id: 'wt_energetic', labelAr: 'شيلة حماسية', value: 'أبي شيلة حماسية', field: 'workType' },
        { id: 'wt_romantic', labelAr: 'أغنية رومانسية', value: 'أبي أغنية رومانسية هادئة', field: 'workType' },
      ];
    case 'lyrics':
      if (spec.lyricsStatus === 'draft_awaiting_approval') {
        return [
          { id: 'lyr_approve', labelAr: 'اعتماد الكلمات كما هي', value: 'أعتمد الكلمات كما هي', field: 'action' },
          { id: 'lyr_enhance', labelAr: 'تحسين الوزن والقافية', value: 'حسّن الوزن والقافية مع الحفاظ على المعنى', field: 'action' },
        ];
      }
      return [
        { id: 'lm_ready', labelAr: 'لدي كلمات جاهزة', value: 'لدي كلمات جاهزة سألصقها أو أرفعها الآن', field: 'lyricsMode' },
        { id: 'lm_ai', labelAr: 'اكتب لي الكلمات', value: 'أريد من شيلتي كتابة الكلمات', field: 'lyricsMode' },
        { id: 'lm_enh', labelAr: 'لدي كلمات وأريد تحسينها', value: 'لدي كلمات وأريد تحسينها وتجهيزها للغناء', field: 'lyricsMode' },
      ];
    case 'musical_style':
      return getCompatibleStylesForWork(spec.workType)
        .slice(0, 6)
        .map((s) => ({
          id: `st_${s.id}`,
          labelAr: s.labelAr,
          value: `اللون الموسيقي: ${s.labelAr}`,
          field: 'musicalStyle',
          hintAr: s.hintAr,
        }));
    case 'rhythm_energy':
      return getCompatibleEnergiesForStyle(spec.musicalStyle, spec.workType).map((e) => ({
        id: `re_${e.id}`,
        labelAr: e.labelAr,
        value: `الإيقاع والطاقة: ${e.labelAr}`,
        field: 'rhythmEnergy',
        hintAr: e.hintAr,
      }));
    case 'vocal_performance':
      if (!spec.vocalCharacter) {
        return getCompatibleVocalCharacters(spec.workType).map((v) => ({
          id: `vc_${v.id}`,
          labelAr: v.labelAr,
          value: `طبيعة الصوت: ${v.labelAr}`,
          field: 'vocalCharacter',
          hintAr: v.hintAr,
        }));
      }
      return VOCAL_DELIVERIES.map((d) => ({
        id: `vd_${d.id}`,
        labelAr: d.labelAr,
        value: `أسلوب الأداء: ${d.labelAr}`,
        field: 'vocalDelivery',
        hintAr: d.hintAr,
      }));
    case 'arrangement':
      return getCompatibleArrangementsForStyle(spec.musicalStyle).map((a) => ({
        id: `ar_${a.id}`,
        labelAr: a.labelAr,
        value: `التوزيع والآلات: ${a.labelAr}`,
        field: 'arrangement',
        hintAr: a.hintAr,
      }));
    case 'extra_details':
      return [
        { id: 'ex_skip', labelAr: 'تجاوز وانتقل لمراجعة الطلب', value: 'تجاوز التفاصيل الإضافية وانتقل لمراجعة الطلب', field: 'action' },
        { id: 'ex_dur90', labelAr: 'المدة دقيقتان مع لازمة قوية', value: 'المدة دقيقتان مع مقدمة قصيرة ولازمة قوية وردّات جماعية', field: 'durationSec' },
        { id: 'ex_dur180', labelAr: 'المدة ٣ دقائق فخمة', value: 'المدة ٣ دقائق مع مقدمة فخمة ووضوح عالٍ للكلمات', field: 'durationSec' },
      ];
    case 'review':
    default:
      return [];
  }
}

export function getWorkTypeMeta(id?: WorkTypeId) {
  return WORK_TYPES.find((w) => w.id === id);
}

export function getMusicalStyleMeta(id?: MusicalStyleId) {
  return MUSICAL_STYLES.find((s) => s.id === id);
}

export function getRhythmEnergyMeta(id?: RhythmEnergyId) {
  return RHYTHM_ENERGIES.find((r) => r.id === id);
}

export function getVocalCharacterMeta(id?: VocalCharacterId) {
  return VOCAL_CHARACTERS.find((v) => v.id === id);
}

export function getVocalDeliveryMeta(id?: VocalDeliveryId) {
  return VOCAL_DELIVERIES.find((v) => v.id === id);
}

export function getArrangementMeta(id?: ArrangementId) {
  return ARRANGEMENTS.find((a) => a.id === id);
}
