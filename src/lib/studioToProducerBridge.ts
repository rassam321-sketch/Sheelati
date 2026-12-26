import {
  createDefaultClientSpec,
  ProducerJobClient,
  ProducerPreviewClient,
  ProducerResultClient,
  ProducerSpecClient,
  PronunciationRuleClient,
} from '../components/producer/producerTypes';
import { ProductionJobSummary } from '../components/production/StudioRefinementPanel';
import { StudioType } from '../components/production/VocalLyricsMelodyEditor';
import { approximatePhoneticHint } from './arabicPronunciation';

export const STUDIO_HANDOFF_STORAGE_KEY = 'sheelati_studio_handoff_spec_v1';

export interface ClassicStudioBridgeInput {
  studioType: StudioType;
  subGenre?: string;
  subGenreLabelAr?: string;
  title: string;
  lyrics: string;
  dialect: string;
  regionalStyle: string;
  maqam: string;
  mood: string;
  bpm: number;
  durationSec: number;
  voiceProfileId: string;
  preferredFormat: 'mp3' | 'wav';
  zaffaNames?: {
    groomName?: string;
    brideName?: string;
    familyName?: string;
  };
}

export interface StudioHandoffPayload {
  spec: ProducerSpecClient;
  sourceStudioType: StudioType;
  sourceStudioLabelAr: string;
  createdAt: string;
}

const DIALECT_TO_AR: Record<string, string> = {
  najdi: 'نجدية سعودية',
  hijazi: 'حجازية سعودية',
  janoubi: 'جنوبية عسيرية سعودية',
  khaleeji: 'خليجية حديثة',
  bedouin_nabati: 'بدوية نبطية تراثية',
  yemeni: 'يمنية أصيلة',
};

function mapWorkType(studioType: StudioType, subGenre = '', regionalStyle = ''): string {
  const combined = `${subGenre} ${regionalStyle}`.toLowerCase();
  if (studioType === 'zaffa') return 'zaffa';
  if (combined.includes('ardah_janoub') || (combined.includes('ardah') && combined.includes('janoub'))) {
    return 'ardah_janoubiya';
  }
  if (combined.includes('ardah')) return 'ardah_najdiya';
  if (combined.includes('samri')) return 'samri';
  if (studioType === 'song') {
    return combined.includes('romantic') || combined.includes('tarab') ? 'song_romantic' : 'song';
  }
  if (combined.includes('hamas') || combined.includes('energetic') || combined.includes('enthusiastic')) {
    return 'shayla_energetic';
  }
  if (combined.includes('praise') || combined.includes('madh')) return 'shayla_praise';
  if (combined.includes('national') || combined.includes('watani')) return 'shayla_national';
  return 'shayla';
}

function mapMusicalStyle(regionalStyle = '', dialect = '', subGenre = ''): string {
  const combined = `${regionalStyle} ${dialect} ${subGenre}`.toLowerCase();
  if (combined.includes('ardah_janoub') || (combined.includes('ardah') && combined.includes('janoub'))) {
    return 'ardah_janoubiya';
  }
  if (combined.includes('ardah')) return 'ardah_najdiya';
  if (combined.includes('samri')) return 'samri';
  if (combined.includes('janoub') || combined.includes('asiri') || combined.includes('khotwa')) {
    return 'janoubi_asiri';
  }
  if (combined.includes('hijaz')) return 'hijazi';
  if (combined.includes('yemen')) return 'yemeni';
  if (combined.includes('khaleeji') || combined.includes('modern')) return 'khaleeji_modern';
  if (combined.includes('najdi') || combined.includes('bedouin')) return 'najdi_authentic';
  return 'folk_traditional';
}

function mapRhythmEnergy(mood = '', bpm = 100): string {
  const m = mood.toLowerCase();
  if (m.includes('high') || m.includes('fierce') || bpm >= 122) return 'high_energy';
  if (m.includes('enthusiastic') || m.includes('energetic') || m.includes('hamas') || bpm >= 108) {
    return 'energetic';
  }
  if (m.includes('romantic') || m.includes('calm') || m.includes('sad') || bpm <= 82) {
    return 'calm_romantic';
  }
  if (m.includes('luxurious') || m.includes('royal') || m.includes('majestic') || m.includes('pride')) {
    return 'luxurious_majestic';
  }
  return 'medium_balanced';
}

function mapVocalProfile(voiceProfileId = '', workType = ''): {
  vocalCharacter: string;
  vocalDelivery: string;
  raddatEnabled: boolean;
} {
  const v = voiceProfileId.toLowerCase();
  const isFemale = v.includes('female') || v.includes('woman') || v.includes('bride');
  const isEnsemble = v.includes('ensemble') || v.includes('chorus') || v.includes('group');
  const isArdah = workType === 'ardah_janoubiya' || workType === 'ardah_najdiya';

  const vocalCharacter = isFemale
    ? 'female_expressive'
    : v.includes('warm') || v.includes('romantic') || v.includes('tenor')
    ? 'male_warm'
    : v.includes('folk') || v.includes('traditional') || isArdah
    ? 'male_folk_strong'
    : 'male_booming';

  const vocalDelivery = isEnsemble
    ? 'group_chorus'
    : isArdah || workType === 'samri' || workType === 'shayla_energetic'
    ? 'lead_with_raddat'
    : 'solo_lead';

  return {
    vocalCharacter,
    vocalDelivery,
    raddatEnabled: vocalDelivery === 'lead_with_raddat' || vocalDelivery === 'group_chorus',
  };
}

function mapArrangement(musicalStyle: string, studioType: StudioType): string {
  if (musicalStyle === 'ardah_janoubiya' || musicalStyle === 'ardah_najdiya') {
    return 'ardah_traditional_drums';
  }
  if (musicalStyle === 'samri') return 'samri_percussion';
  if (studioType === 'song' || musicalStyle === 'khaleeji_modern') return 'khaleeji_modern_full';
  if (studioType === 'zaffa') return 'full_folk_band';
  return 'drums_daf_only';
}

export function mapClassicStudioToProducerSpec(input: ClassicStudioBridgeInput): ProducerSpecClient {
  const workType = mapWorkType(input.studioType, input.subGenre, input.regionalStyle);
  const musicalStyle = mapMusicalStyle(input.regionalStyle, input.dialect, input.subGenre);
  const rhythmEnergy = mapRhythmEnergy(input.mood, input.bpm);
  const { vocalCharacter, vocalDelivery, raddatEnabled } = mapVocalProfile(
    input.voiceProfileId,
    workType
  );
  const arrangement = mapArrangement(musicalStyle, input.studioType);

  const pronunciationRules: PronunciationRuleClient[] = [];
  if (input.studioType === 'zaffa' && input.zaffaNames) {
    const namesToLock: Array<{ value?: string; noteAr: string }> = [
      { value: input.zaffaNames.groomName, noteAr: 'اسم العريس في الزفة — يُنطق بوضوح وفخامة' },
      { value: input.zaffaNames.brideName, noteAr: 'اسم العروس في الزفة — يُنطق بوضوح وعذوبة' },
      { value: input.zaffaNames.familyName, noteAr: 'اسم العائلة في الزفة — يُنطق بوضوح كامل' },
    ];
    namesToLock.forEach((item, idx) => {
      const clean = (item.value || '').trim();
      if (!clean) return;
      pronunciationRules.push({
        id: `zaffa_name_${idx + 1}`,
        word: clean,
        phoneticHint: approximatePhoneticHint(clean),
        noteAr: item.noteAr,
      });
    });
  }

  const cleanLyrics = (input.lyrics || '').trim();
  const base = createDefaultClientSpec(DIALECT_TO_AR[input.dialect] || input.dialect);

  return {
    ...base,
    title: input.title.trim() || input.subGenreLabelAr || 'عمل غنائي من الاستوديو',
    workType,
    musicalStyle,
    dialect: DIALECT_TO_AR[input.dialect] || input.dialect || 'سعودية خليجية',
    rhythmEnergy,
    bpmTarget: Math.max(60, Math.min(160, Math.round(input.bpm || 100))),
    vocalCharacter,
    vocalDelivery,
    raddatEnabled,
    arrangement,
    pronunciationRules,
    lyricsMode: 'ready',
    lyricsStatus: cleanLyrics.length >= 8 ? 'approved' : 'missing',
    rawLyrics: cleanLyrics,
    approvedLyrics: cleanLyrics,
    durationSec: Math.max(45, Math.min(300, Math.round(input.durationSec || 120))),
    preferredFormat: input.preferredFormat === 'wav' ? 'wav' : 'mp3',
    extraNotes: `محوّل من الاستوديو الكلاسيكي (${input.studioType}) · المقام المختار: ${input.maqam} · الإيقاع: ${input.bpm} BPM`,
    skippedStages: ['extra_details'],
  };
}

export function saveStudioHandoffSpec(
  spec: ProducerSpecClient,
  sourceStudioType: StudioType,
  sourceStudioLabelAr: string
): void {
  try {
    const payload: StudioHandoffPayload = {
      spec,
      sourceStudioType,
      sourceStudioLabelAr,
      createdAt: new Date().toISOString(),
    };
    window.sessionStorage.setItem(STUDIO_HANDOFF_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function consumeStudioHandoffSpec(): StudioHandoffPayload | null {
  try {
    const raw = window.sessionStorage.getItem(STUDIO_HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(STUDIO_HANDOFF_STORAGE_KEY);
    const parsed = JSON.parse(raw) as StudioHandoffPayload;
    if (!parsed || !parsed.spec) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function mapLyriaResponseToProductionJobSummary(params: {
  studioType: StudioType;
  subGenre: string;
  title: string;
  dialect: string;
  maqam: string;
  bpm: number;
  durationSec: number;
  voiceProfileId: string;
  job: ProducerJobClient;
  result: ProducerResultClient;
  preview: ProducerPreviewClient;
}): ProductionJobSummary {
  const isTrueSinging = Boolean(params.result.isTrueLyriaAudio && !params.result.isMockTest);
  const canonicalClassification: ProductionJobSummary['actualClassification'] = isTrueSinging
    ? 'true_melodic_singing'
    : 'instrumental_only';

  return {
    jobId: params.job.jobId,
    studioType: params.studioType,
    subGenre: params.subGenre,
    title: params.title,
    providerId: 'google_lyria_4',
    providerName: `Google ${params.result.modelId || 'lyria-4'}`,
    actualClassification: canonicalClassification,
    isTrueSinging,
    voiceProfileId: params.voiceProfileId,
    dialect: params.dialect,
    maqam: params.maqam,
    bpm: params.bpm,
    durationSec: params.result.durationSec || params.durationSec,
    status: params.job.status,
    selectedVariant: 'A',
    estimatedCostUsd: params.job.estimatedCostUsd,
    actualCostUsd: params.job.actualCostUsd,
    errorMessage: params.job.errorMessage,
    createdAt: params.job.createdAt,
    concepts: [
      {
        variant: 'A',
        conceptTitleAr: isTrueSinging
          ? `تسجيل Google ${params.result.modelId} الغنائي الحقيقي`
          : 'طلب Google Lyria 4 محفوظ (بانتظار التفعيل — صفر تكلفة)',
        melodyDirectionAr: params.preview.explanationAr,
        performanceDirectionAr: isTrueSinging
          ? 'غناء عربي حقيقي مولّد فعلياً عبر Google Lyria 4'
          : 'لم يتم توليد صوت غنائي بعد — بوابة الدفع مقفلة أو غير مفعّلة',
        arrangementDirectionAr: `المقام: ${params.maqam} · الإيقاع: ${params.bpm} BPM`,
        targetBpm: params.bpm,
        targetMaqam: params.maqam,
        status: params.job.status,
        isTrueSinging,
        canonicalClassification,
        audioUrl: isTrueSinging ? params.result.audioStreamUrl : undefined,
        estimatedCostUsd: params.job.actualCostUsd || params.job.estimatedCostUsd,
        errorMessage: params.job.errorMessage,
      },
    ],
    versions: [
      {
        versionId: params.preview.promptVersionId,
        labelAr: `النسخة v${params.preview.promptVersionNumber} · Google ${params.result.modelId}`,
        createdAt: params.preview.createdAt,
        providerId: 'google_lyria_4',
        operation: 'lyria_4_generation',
        canonicalClassification,
        isTrueSinging,
        notesAr: params.job.statusMessageAr,
      },
    ],
  };
}
