import {
  analyzeAndStructureArabicLyrics,
  formatLyricsForMusicProvider,
  stripStructuralLabelsFromArabicLyrics,
  StructuredLyricSection,
  StructuredShaylaLyrics,
} from '../arabicLyricsEngine';

export type SongSectionKind = 'intro' | 'verse' | 'chorus' | 'bridge' | 'response' | 'outro';

export interface EditableSongSection {
  id: string;
  kind: SongSectionKind;
  labelAr: string;
  labelEn: string;
  lines: string[];
  estimatedSec: number;
  lockedByUser?: boolean;
}

export interface SongStructureAnalysis {
  originalLyrics: string;
  preservesOriginalText: true;
  userLyricsProtected: true;
  detectedDialectAr: string;
  estimatedMeterAr: string;
  rhymePatternAr: string;
  lineCount: number;
  wordCount: number;
  avgSyllablesPerLine: number;
  sections: EditableSongSection[];
  pronunciationAmbiguities: StructuredShaylaLyrics['pronunciationAmbiguities'];
  suggestedTashkeelLyrics: string;
  cadenceNotesAr: string;
  totalEstimatedDurationSec: number;
}

const SECTION_LABELS: Record<SongSectionKind, { ar: string; en: string }> = {
  intro: { ar: 'المقدمة', en: 'Intro' },
  verse: { ar: 'كوبليه', en: 'Verse' },
  chorus: { ar: 'اللازمة', en: 'Chorus' },
  bridge: { ar: 'الجسر اللحني', en: 'Bridge' },
  response: { ar: 'رد جماعي', en: 'Group Response' },
  outro: { ar: 'الخاتمة', en: 'Outro' },
};

/**
 * 5. SongStructureService
 * Handles sectioning (Intro / Verses / Chorus / Bridge / Outro), rhyme & Arabic meter detection,
 * pronunciation checks, and strict protection against unauthorized lyric modification.
 */
export class SongStructureService {
  async analyzeStructure(input: {
    lyrics: string;
    dialect?: string;
    category?: string;
    bpm?: number;
  }): Promise<SongStructureAnalysis> {
    const structured = await analyzeAndStructureArabicLyrics({
      lyrics: input.lyrics,
      dialect: input.dialect,
      category: input.category,
    });

    const secPerLine = input.bpm && input.bpm > 110 ? 3.2 : input.bpm && input.bpm < 88 ? 4.4 : 3.8;
    let verseCounter = 1;

    const editableSections: EditableSongSection[] = structured.sections.map((sec, idx) => {
      let kind: SongSectionKind = sec.type;
      if (idx === 0 && structured.sections.length >= 4 && sec.lines.length <= 2 && sec.type === 'verse') {
        kind = 'intro';
      } else if (idx === structured.sections.length - 1 && sec.type === 'bridge') {
        kind = 'outro';
      }

      const labelAr =
        kind === 'verse' ? `الكوبليه ${verseCounter++}` : SECTION_LABELS[kind].ar;
      const labelEn =
        kind === 'verse' ? `Verse ${verseCounter - 1}` : SECTION_LABELS[kind].en;

      return {
        id: sec.id || `sec_${idx + 1}`,
        kind,
        labelAr,
        labelEn,
        lines: [...sec.lines],
        estimatedSec: Math.max(8, Math.round(sec.lines.length * secPerLine)),
        lockedByUser: true,
      };
    });

    const totalEstimatedDurationSec = Math.max(
      30,
      editableSections.reduce((sum, s) => sum + s.estimatedSec, 0) + 8
    );

    return {
      originalLyrics: structured.originalLyrics,
      preservesOriginalText: true,
      userLyricsProtected: true,
      detectedDialectAr: structured.detectedDialectAr,
      estimatedMeterAr: structured.estimatedMeterAr,
      rhymePatternAr: structured.rhymePatternAr,
      lineCount: structured.lineCount,
      wordCount: structured.wordCount,
      avgSyllablesPerLine: structured.avgSyllablesPerLine,
      sections: editableSections,
      pronunciationAmbiguities: structured.pronunciationAmbiguities,
      suggestedTashkeelLyrics: structured.suggestedTashkeelLyrics,
      cadenceNotesAr: structured.cadenceNotesAr,
      totalEstimatedDurationSec,
    };
  }

  /**
   * Composes user-edited sections back into canonical lyrics while enforcing verbatim preservation.
   */
  composeFromSections(sections: EditableSongSection[], includeBracketTags = true): string {
    return sections
      .filter((s) => s.lines.some((l) => l.trim().length > 0))
      .map((s) => {
        const cleanLines = s.lines.map((l) => l.trim()).filter(Boolean).join('\n');
        if (!includeBracketTags) return cleanLines;
        const tag =
          s.kind === 'intro'
            ? '[المقدمة]'
            : s.kind === 'chorus'
            ? '[اللازمة]'
            : s.kind === 'bridge'
            ? '[الجسر]'
            : s.kind === 'response'
            ? '[رد جماعي]'
            : s.kind === 'outro'
            ? '[الخاتمة]'
            : `[${s.labelAr || 'كوبليه'}]`;
        return `${tag}\n${cleanLines}`;
      })
      .join('\n\n');
  }

  /**
   * Verifies that no user poem words were silently altered or truncated before dispatch.
   */
  verifyUserLyricsPreserved(userOriginalLyrics: string, candidateOutputLyrics: string): {
    preserved: boolean;
    originalWordCount: number;
    candidateWordCount: number;
  } {
    const cleanOrig = stripStructuralLabelsFromArabicLyrics(userOriginalLyrics).cleanedLyrics.trim();
    const cleanCand = stripStructuralLabelsFromArabicLyrics(candidateOutputLyrics).cleanedLyrics.trim();
    const origWords = cleanOrig.split(/\s+/).filter(Boolean);
    const candWords = cleanCand.split(/\s+/).filter(Boolean);
    return {
      preserved: cleanOrig === cleanCand && origWords.length === candWords.length,
      originalWordCount: origWords.length,
      candidateWordCount: candWords.length,
    };
  }

  formatForProvider(
    structured: StructuredShaylaLyrics,
    useApprovedTashkeel: boolean,
    providerId: string
  ): string {
    if (providerId === 'google_lyria_4') {
      return formatLyricsForMusicProvider(structured, useApprovedTashkeel, 'google_lyria_3');
    }
    return formatLyricsForMusicProvider(structured, useApprovedTashkeel, providerId);
  }
}

export const songStructureService = new SongStructureService();
export type { StructuredLyricSection, StructuredShaylaLyrics };
