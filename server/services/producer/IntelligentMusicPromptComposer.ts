import crypto from 'crypto';
import {
  createStructuredJsonInteraction,
  isGeminiTextConfigured,
} from '../geminiTextClient';
import {
  getArrangementMeta,
  getMusicalStyleMeta,
  getRhythmEnergyMeta,
  getVocalCharacterMeta,
  getVocalDeliveryMeta,
  getWorkTypeMeta,
} from './MusicPreferenceManager';
import {
  ComposedPrompt13,
  LyriaModelId,
  ProducerSpec,
  Prompt13Sections,
} from './types';

interface RegionalProfileBlueprint {
  identityEn: string;
  dialectPronunciationEn: string;
  rhythmSignatureEn: string;
  coreInstrumentationEn: string;
  forbiddenDriftEn: string[];
}

const REGIONAL_BLUEPRINTS: Record<string, RegionalProfileBlueprint> = {
  ardah_janoubiya: {
    identityEn:
      'Authentic Southern Saudi Ardah (Ardah Janoubiya from Asir, Al-Baha, and the Southern Highlands) with proud ceremonial tribal cadence, earthy mountain call-and-response rows (Sufuf), and deeply rooted highland phrasing.',
    dialectPronunciationEn:
      'Authentic Southern Saudi / Asiri Arabic dialect with clear consonant articulation, natural poetic pauses between hemistichs, and zero foreign or Levantine/Egyptian accent drift.',
    rhythmSignatureEn:
      'Driving traditional Al-Zeer (deep double-headed highland war drum) paired with interlocking Southern frame drums (Tar/Daf) and synchronized rhythmic handclaps.',
    coreInstrumentationEn:
      'Traditional Southern Saudi Al-Zeer bass drum, ceremonial frame drums, and crisp collective handclaps (Tasfiq) carrying the pulse.',
    forbiddenDriftEn: [
      'Do NOT turn this Southern Ardah into Samri rhythm',
      'Do NOT add modern Khaleeji pop synths, electronic EDM beats, trap hi-hats, or Western pop guitar',
      'Do NOT drift into Egyptian or Levantine melodic phrasing',
    ],
  },
  ardah_najdiya: {
    identityEn:
      'Authentic Royal Najdi Ardah (Al-Ardah Al-Najdiya) with stately ceremonial dignity, grounded Takhmir and Tathlith drumming cadence, and commanding Central Arabian poetic delivery.',
    dialectPronunciationEn:
      'Authentic Najdi Saudi Arabic pronunciation honoring Nabati poetic meter, crisp gutterals, and stately phrasing.',
    rhythmSignatureEn:
      'Stately ceremonial Najdi Ardah drumming (Takhmir bass drums and Tathlith accent drums) locked to a majestic marching pulse.',
    coreInstrumentationEn:
      'Traditional Najdi Ardah Takhmir and Tathlith drums with resonant ceremonial frame drums and unified vocal rows.',
    forbiddenDriftEn: [
      'Do NOT convert Najdi Ardah into fast Khaleeji dance pop or electronic club music',
      'Do NOT add electric guitars, EDM drops, or Western drum kits',
    ],
  },
  samri: {
    identityEn:
      'Authentic Najdi Samri folk heritage with warm nocturnal desert gathering warmth, swaying triplet-feel Tiran pulse, and lyrical call-and-response vocal lines.',
    dialectPronunciationEn:
      'Authentic Najdi Saudi Arabic dialect with expressive Nabati lyricism and smooth melodic glides.',
    rhythmSignatureEn:
      'Classic swaying Samri percussion pattern driven by hand-played Tiran frame drums and responsive rhythmic handclaps.',
    coreInstrumentationEn:
      'Traditional Samri Tiran frame drums, rhythmic claps, and tasteful supportive Oud phrasing when permitted.',
    forbiddenDriftEn: [
      'Do NOT overwrite the Samri groove with heavy Southern Ardah war drums or EDM bass drops',
      'Do NOT add heavy rock distortion or Western brass',
    ],
  },
  janoubi_asiri: {
    identityEn:
      'Authentic Southern Saudi Asiri highland musical identity blending Khotwah/Ardah rhythmic vitality with proud regional melodic ornamentation.',
    dialectPronunciationEn:
      'Clear Southern Saudi Arabic dialect with expressive highland vocal inflection and crisp poetic enunciation.',
    rhythmSignatureEn:
      'Lively Southern highland percussion with Al-Zeer drum accents, hand drums, and energetic row claps.',
    coreInstrumentationEn:
      'Al-Zeer drum, traditional Southern frame drums, rhythmic claps, and optional folk melodic phrasing.',
    forbiddenDriftEn: [
      'Do NOT dilute the Southern highland pulse into generic Western pop or slow ballad tempo',
    ],
  },
  najdi_authentic: {
    identityEn:
      'Authentic Central Saudi Najdi Shayla and Gulf heritage rooted in Nabati poetry, noble melodic arches (Bayati / Rast / Hijaz feel), and commanding vocal presence.',
    dialectPronunciationEn:
      'Authentic Najdi Saudi Arabic dialect with clear Nabati poetic articulation, natural breathing, and faithful pronunciation of every written word.',
    rhythmSignatureEn:
      'Grounded Saudi Gulf rhythmic pulse (Khaleeji / Dosaari / Shayla cadence) tightly synchronized with poetic syllables.',
    coreInstrumentationEn:
      'Traditional Gulf percussion (Daf, Mirwas, Tiran), warm Arabic Oud, subtle Rababa/Nay color when arranged, and deep balanced low-end.',
    forbiddenDriftEn: [
      'Do NOT use robotic narration, spoken-word recitation, or Western EDM drops',
    ],
  },
  hijazi: {
    identityEn:
      'Authentic Western Saudi Hijazi musical heritage (Makkah, Madinah, Jeddah, Taif) with festive elegance, Majrur/Khobaiti rhythmic lift, and refined modal ornamentation.',
    dialectPronunciationEn:
      'Natural Hijazi Saudi Arabic pronunciation with melodic clarity and refined ceremonial delivery.',
    rhythmSignatureEn:
      'Refined Hijazi rhythmic cadence with lively frame drums, Mirwas accents, and celebratory flow.',
    coreInstrumentationEn:
      'Hijazi frame drums, Mirwas percussion, expressive Oud, graceful Arabic strings, and celebratory festive lift.',
    forbiddenDriftEn: [
      'Do NOT turn Hijazi phrasing into heavy Western rock or dark industrial electronic textures',
    ],
  },
  yemeni: {
    identityEn:
      'Authentic Yemeni Tarab and Gulf folk musical character with intricate rhythmic syncopation, expressive Oud interplay, and soulful Arabic Maqam ornamentation.',
    dialectPronunciationEn:
      'Authentic Yemeni / Southern Arabian Arabic pronunciation with rich emotional phrasing.',
    rhythmSignatureEn:
      'Syncopated Yemeni Sharh / Bar’a traditional percussion groove with lively Mirwas and hand drums.',
    coreInstrumentationEn:
      'Expressive Qanbus/Oud lead phrasing, traditional Yemeni percussion, and warm supportive strings.',
    forbiddenDriftEn: [
      'Do NOT replace the syncopated Yemeni groove with rigid 4/4 electronic club beats',
    ],
  },
  khaleeji_modern: {
    identityEn:
      'High-end Modern Khaleeji studio production balancing authentic Arabian Gulf Maqam melodies with polished Riyadh/Dubai commercial arrangement.',
    dialectPronunciationEn:
      'Natural Saudi/Khaleeji Arabic vocal articulation with expressive studio intimacy and clear syllable diction.',
    rhythmSignatureEn:
      'Polished Khaleeji Adani / Rumba-Khaleeji / Dosari percussion pocket with crisp Mirwas, Daf, and tight modern low-end.',
    coreInstrumentationEn:
      'Studio Arabic Oud, lush sweeping orchestral strings, refined Khaleeji percussion (Mirwas, Daf, Tabla), warm bass, and subtle contemporary keys.',
    forbiddenDriftEn: [
      'Do NOT sound like non-Arabic generic synth-pop or spoken-word voiceover',
    ],
  },
  folk_traditional: {
    identityEn:
      'Authentic Saudi & Gulf regional folk performance preserving live acoustic ensemble character and traditional rhythmic swing.',
    dialectPronunciationEn:
      'Authentic Saudi/Gulf Arabic pronunciation with clear traditional poetic cadence.',
    rhythmSignatureEn:
      'Traditional acoustic Gulf folk percussion with organic live swing and collective handclaps.',
    coreInstrumentationEn:
      'Traditional frame drums, folk percussion, handclaps, and authentic regional acoustic instrumentation.',
    forbiddenDriftEn: [
      'Do NOT add artificial club synths or overly processed auto-tune artifacts',
    ],
  },
  heritage_modern_fusion: {
    identityEn:
      'Refined Saudi Heritage-Meets-Modern cinematic fusion uniting authentic Gulf percussion and Nabati vocal identity with grand modern studio depth.',
    dialectPronunciationEn:
      'Clear Saudi/Khaleeji Arabic diction maintaining traditional poetic respect.',
    rhythmSignatureEn:
      'Traditional Gulf rhythmic foundation enhanced with deep cinematic studio percussion punch.',
    coreInstrumentationEn:
      'Traditional Saudi drums and Daf blended cleanly with Arabic Oud, rich orchestral strings, and warm modern sub-bass.',
    forbiddenDriftEn: [
      'Do NOT overpower the authentic Arabic vocal melody with harsh EDM noise',
    ],
  },
};

function buildDeterministicSections(spec: ProducerSpec): {
  sections: Prompt13Sections;
  negativeRules: string[];
} {
  const workMeta = getWorkTypeMeta(spec.workType);
  const styleMeta = getMusicalStyleMeta(spec.musicalStyle);
  const energyMeta = getRhythmEnergyMeta(spec.rhythmEnergy);
  const vocalCharMeta = getVocalCharacterMeta(spec.vocalCharacter);
  const vocalDelMeta = getVocalDeliveryMeta(spec.vocalDelivery);
  const arrMeta = getArrangementMeta(spec.arrangement);

  const regionKey = spec.musicalStyle || 'najdi_authentic';
  const region = REGIONAL_BLUEPRINTS[regionKey] || REGIONAL_BLUEPRINTS.najdi_authentic;
  const bpm = spec.bpmTarget || energyMeta?.bpmDefault || 100;
  const durationSec = Math.max(45, Math.min(300, Math.round(spec.durationSec || 120)));

  const isPercussionOnly =
    spec.arrangement === 'ardah_traditional_drums' || spec.arrangement === 'drums_daf_only';

  const includedStr =
    spec.includedInstruments.length > 0
      ? `Explicitly feature: ${spec.includedInstruments.join(', ')}.`
      : '';

  const instrumentationText = isPercussionOnly
    ? `${arrMeta?.labelEn || 'Traditional drums and frame drums only'}. Rely strictly on authentic acoustic drums, Al-Zeer/frame drums (Daf/Tiran), and rhythmic handclaps. ${includedStr}`.trim()
    : `${region.coreInstrumentationEn} Arrangement direction: ${arrMeta?.labelEn || 'Authentic Gulf ensemble'}. ${includedStr}`.trim();

  const arrangementText = isPercussionOnly
    ? 'Purely percussive and vocal arrangement with spacious acoustic resonance, dynamic drum builds between verses, and powerful choral entry on the chorus—strictly no melodic string/synth clutter.'
    : `Balanced professional studio arrangement (${arrMeta?.labelEn || 'Gulf ensemble'}) leaving generous headroom in the mid-range so the Arabic lead vocal and chorus remain front-and-center throughout.`;

  const negativeRules: string[] = [
    ...region.forbiddenDriftEn,
    'NEVER generate spoken word, poetry recitation without melody, voice-over narration, or robotic text-to-speech — this MUST be genuine melodic singing with real musical pitch, phrasing, and natural breath.',
    'NEVER imitate or clone any real celebrity singer voice; use an original authentic vocal timbre.',
  ];

  if (isPercussionOnly) {
    negativeRules.push(
      'Strictly EXCLUDE melodic string instruments, Oud, Qanun, keyboards, piano, electric guitars, synthesizers, and Western drum machines — use ONLY traditional drums, Daf, and handclaps.'
    );
  }

  if (spec.excludedInstruments.length > 0) {
    negativeRules.push(
      `Strictly EXCLUDE and FORBID the following user-excluded instruments/elements: ${spec.excludedInstruments.join(', ')}.`
    );
  }

  const exactLyricsClean = (spec.approvedLyrics || spec.rawLyrics || '').trim();
  const customRules = Array.isArray(spec.pronunciationRules)
    ? spec.pronunciationRules.filter((r) => r?.word?.trim() && r?.phoneticHint?.trim())
    : [];

  const hasCustomSattamRule = customRules.some((r) => /سَطَّام|سطام|سطّام/i.test(r.word));
  const hasSattamName = /سَطَّام|سطام|سطّام/i.test(`${spec.title || ''} ${exactLyricsClean}`);
  const sattamPronunciationNote =
    hasSattamName && !hasCustomSattamRule
      ? ' CRITICAL NAME PRONUNCIATION: The name "سَطَّام" MUST be sung clearly as "Saṭ-ṭaam" with a strong doubled emphatic Arabic letter ط (ṭṭ / Shadda) followed by a long open AA vowel — never soften the ط or shorten the vowel.'
      : '';

  const customPronunciationBlock =
    customRules.length > 0
      ? ` CUSTOM PRONUNCIATION LOCKS (Honor strictly when singing): ${customRules
          .map(
            (r) =>
              `"${r.word.trim()}" -> "${r.phoneticHint.trim()}"${
                r.noteAr?.trim() ? ` [${r.noteAr.trim()}]` : ''
              }`
          )
          .join('; ')}.`
      : '';

  const sections: Prompt13Sections = {
    musicGenre: `${workMeta?.labelEn || 'Saudi/Gulf Vocal Production'} (${workMeta?.labelAr || 'عمل خليجي'}) — true full-song melodic Arabic vocal performance.`,
    regionalMusicalIdentity: `${styleMeta?.labelEn || 'Authentic Saudi/Gulf'} — ${region.identityEn}`,
    vocalCharacteristics: `${vocalCharMeta?.labelEn || 'Deep expressive Saudi male vocalist'} with natural human resonance, authentic Arabic melodic ornamentation (Arab/Melisma), controlled vibrato, and zero synthetic harshness.`,
    arabicDialectAndPronunciation: `Dialect: ${spec.dialect || 'Saudi/Gulf Arabic'}. ${region.dialectPronunciationEn}${sattamPronunciationNote}${customPronunciationBlock} Vocal clarity level: ${
      spec.vocalClarity === 'studio_front'
        ? 'maximum studio-front intelligibility so every Arabic word is unmistakable'
        : spec.vocalClarity === 'high'
        ? 'high vocal clarity above the rhythm section'
        : 'naturally balanced vocal mix'
    }.`,
    rhythmAndTempo: `${energyMeta?.labelEn || 'Balanced'} energy at approximately ${bpm} BPM. ${region.rhythmSignatureEn}`,
    instrumentation: instrumentationText,
    musicalArrangement: arrangementText,
    songStructure: `Target duration ~${durationSec} seconds. Intro: ${spec.introStyle}. Structured Arabic Verse -> Memorable Chorus (${spec.chorusEmphasis}) -> Verse 2 -> Climax Chorus${
      spec.raddatEnabled ? ' with energetic group call-and-response (Raddat)' : ''
    } -> Resolved Outro (${spec.outroStyle}).`,
    energyAndEmotion: `${energyMeta?.labelEn || 'Expressive & Authentic'} emotional arc${
      spec.lyricsBrief?.emotion ? ` evoking ${spec.lyricsBrief.emotion}` : ''
    }, building organically from an engaging opening into an unforgettable chorus peak.`,
    vocalDelivery: `${vocalDelMeta?.labelEn || 'Lead Vocalist'}${
      spec.raddatEnabled
        ? ' featuring authentic synchronized male chorus responses (Raddat) answering key lines.'
        : ' with cohesive rhythmic-melodic synchronization.'
    }`,
    productionQuality:
      'Master-grade commercial Saudi/Gulf recording studio acoustics, warm analog-style low end, crisp transient drum clarity, wide natural stereo imaging, clean vocal presence, and balanced loudness ready for release.',
    exactLyrics: exactLyricsClean,
    negativeInstructions: negativeRules.map((r) => `- ${r}`).join('\n'),
  };

  return { sections, negativeRules };
}

export function format13SectionPromptEn(sections: Prompt13Sections): string {
  return [
    `1. Music Genre:\n${sections.musicGenre}`,
    `2. Regional Musical Identity:\n${sections.regionalMusicalIdentity}`,
    `3. Vocal Characteristics:\n${sections.vocalCharacteristics}`,
    `4. Arabic Dialect and Pronunciation:\n${sections.arabicDialectAndPronunciation}`,
    `5. Rhythm and Tempo:\n${sections.rhythmAndTempo}`,
    `6. Instrumentation:\n${sections.instrumentation}`,
    `7. Musical Arrangement:\n${sections.musicalArrangement}`,
    `8. Song Structure:\n${sections.songStructure}`,
    `9. Energy and Emotion:\n${sections.energyAndEmotion}`,
    `10. Vocal Delivery:\n${sections.vocalDelivery}`,
    `11. Production Quality:\n${sections.productionQuality}`,
    `12. Exact Lyrics (Sing these EXACT Arabic lyrics verbatim without altering, skipping, or inventing words):\n[LYRICS_START]\n${sections.exactLyrics}\n[LYRICS_END]`,
    `13. Negative Instructions (Strictly Forbidden):\n${sections.negativeInstructions}`,
  ].join('\n\n');
}

export function buildArabicHumanSummary(spec: ProducerSpec): string {
  const work = getWorkTypeMeta(spec.workType)?.labelAr || 'عمل غنائي';
  const style = getMusicalStyleMeta(spec.musicalStyle)?.labelAr || 'سعودي خليجي';
  const energy = getRhythmEnergyMeta(spec.rhythmEnergy)?.labelAr || 'متوازن';
  const vocal = getVocalCharacterMeta(spec.vocalCharacter)?.labelAr || 'صوت غنائي أصيل';
  const delivery = getVocalDeliveryMeta(spec.vocalDelivery)?.labelAr || 'أداء متكامل';
  const arr = getArrangementMeta(spec.arrangement)?.labelAr || 'توزيع متناسق';
  const excluded =
    spec.excludedInstruments.length > 0
      ? ` · استبعاد: ${spec.excludedInstruments.join('، ')}`
      : '';
  const pronCount = Array.isArray(spec.pronunciationRules) ? spec.pronunciationRules.length : 0;
  const pronLabel = pronCount > 0 ? ` · ${pronCount} قواعد نطق مخصصة` : '';
  return `${work} باللون ${style} · إيقاع ${energy} (${spec.bpmTarget || 100} BPM) · ${vocal} (${delivery}) · ${arr}${excluded}${pronLabel} · المدة المستهدفة ${spec.durationSec} ثانية.`;
}

/**
 * IntelligentMusicPromptComposer:
 * Converts structured Saudi/Gulf user preferences + verbatim Arabic lyrics into a tailored,
 * non-generic 13-part English production prompt engineered for Google Lyria (`lyria-4`),
 * with optional Gemini musical-director refinement while guaranteeing 100% verbatim Arabic lyrics
 * and strict Negative Instructions.
 */
export async function composeIntelligentLyriaPrompt(input: {
  spec: ProducerSpec;
  versionNumber?: number;
  targetModel?: LyriaModelId;
  reasonAr?: string;
  revisionHintEn?: string;
  enrichWithGemini?: boolean;
}): Promise<ComposedPrompt13> {
  const versionNumber = Math.max(1, input.versionNumber || 1);
  const targetModel: LyriaModelId = input.targetModel || 'lyria-4';
  const { sections: baseSections, negativeRules } = buildDeterministicSections(input.spec);

  let finalSections: Prompt13Sections = { ...baseSections };
  let composedBy: 'gemini_enriched' | 'deterministic_gulf_composer' = 'deterministic_gulf_composer';

  if (input.revisionHintEn) {
    finalSections.musicalArrangement = `${finalSections.musicalArrangement} Revision emphasis: ${input.revisionHintEn}`;
  }

  // Optional Gemini musical-director enrichment for richer, bespoke musical phrasing
  if (input.enrichWithGemini !== false && isGeminiTextConfigured()) {
    try {
      const enrichmentSchema = {
        type: 'object',
        properties: {
          regionalMusicalIdentity: { type: 'string' },
          vocalCharacteristics: { type: 'string' },
          rhythmAndTempo: { type: 'string' },
          musicalArrangement: { type: 'string' },
          energyAndEmotion: { type: 'string' },
          extraNegativeInstructions: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'regionalMusicalIdentity',
          'vocalCharacteristics',
          'rhythmAndTempo',
          'musicalArrangement',
          'energyAndEmotion',
        ],
      };

      const { data } = await createStructuredJsonInteraction<{
        regionalMusicalIdentity?: string;
        vocalCharacteristics?: string;
        rhythmAndTempo?: string;
        musicalArrangement?: string;
        energyAndEmotion?: string;
        extraNegativeInstructions?: string[];
      }>({
        systemInstruction:
          'You are an elite Saudi & Gulf music producer writing bespoke English musical production instructions for Google Lyria 4. Be deeply specific about Gulf Maqam feel, authentic Saudi/Khaleeji percussion, and vocal phrasing. NEVER modify or translate Arabic lyrics, NEVER recommend real celebrity voice imitation, and strictly honor all excluded instruments.',
        prompt: JSON.stringify({
          title: input.spec.title,
          workType: input.spec.workType,
          musicalStyle: input.spec.musicalStyle,
          dialect: input.spec.dialect,
          rhythmEnergy: input.spec.rhythmEnergy,
          bpmTarget: input.spec.bpmTarget,
          vocalCharacter: input.spec.vocalCharacter,
          vocalDelivery: input.spec.vocalDelivery,
          arrangement: input.spec.arrangement,
          includedInstruments: input.spec.includedInstruments,
          excludedInstruments: input.spec.excludedInstruments,
          extraNotes: input.spec.extraNotes,
          revisionHintEn: input.revisionHintEn,
          baselineSections: {
            regionalMusicalIdentity: baseSections.regionalMusicalIdentity,
            vocalCharacteristics: baseSections.vocalCharacteristics,
            rhythmAndTempo: baseSections.rhythmAndTempo,
            musicalArrangement: baseSections.musicalArrangement,
            energyAndEmotion: baseSections.energyAndEmotion,
          },
        }),
        schema: enrichmentSchema,
        timeoutMs: 12_000,
        thinkingLevel: 'minimal',
      });

      if (data.regionalMusicalIdentity) finalSections.regionalMusicalIdentity = data.regionalMusicalIdentity.trim();
      if (data.vocalCharacteristics) finalSections.vocalCharacteristics = data.vocalCharacteristics.trim();
      if (data.rhythmAndTempo) finalSections.rhythmAndTempo = data.rhythmAndTempo.trim();
      if (data.musicalArrangement) finalSections.musicalArrangement = data.musicalArrangement.trim();
      if (data.energyAndEmotion) finalSections.energyAndEmotion = data.energyAndEmotion.trim();

      if (Array.isArray(data.extraNegativeInstructions) && data.extraNegativeInstructions.length > 0) {
        const mergedNeg = Array.from(
          new Set([
            ...negativeRules,
            ...data.extraNegativeInstructions.map((s) => String(s || '').trim()).filter(Boolean),
          ])
        );
        finalSections.negativeInstructions = mergedNeg.map((r) => `- ${r}`).join('\n');
      }

      // Strictly re-assert verbatim Arabic lyrics untouched
      finalSections.exactLyrics = baseSections.exactLyrics;
      composedBy = 'gemini_enriched';
    } catch {
      // Fall back cleanly to deterministic Gulf music prompt composer
      composedBy = 'deterministic_gulf_composer';
    }
  }

  const fullPromptEn = format13SectionPromptEn(finalSections);
  const versionId = `pv_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  return {
    versionId,
    versionNumber,
    targetModel,
    sections: finalSections,
    fullPromptEn,
    summaryAr: buildArabicHumanSummary(input.spec),
    negativeRulesList: negativeRules,
    lyricsPreservedVerbatim:
      !baseSections.exactLyrics || fullPromptEn.includes(baseSections.exactLyrics),
    composedBy,
    reasonAr: input.reasonAr || (versionNumber === 1 ? 'إنشاء برومبت الإنتاج الأولي' : `نسخة معدّلة رقم ${versionNumber}`),
    createdAt: new Date().toISOString(),
  };
}
