import { StudioType } from '../../providers/adapters/types';
import { runLyricsAssistant } from '../geminiService';
import { getSubGenreDefinition } from './studioCatalog';
import { songStructureService, SongStructureAnalysis } from './songStructureService';

export interface LyricsDraftRequest {
  studioType: StudioType;
  subGenre?: string;
  action: 'generate' | 'improve' | 'tashkeel' | 'rhyme' | 'zaffa_personalize';
  topic: string;
  existingLyrics?: string;
  dialect?: string;
  mood?: string;
  zaffaNames?: {
    groomName?: string;
    brideName?: string;
    familyName?: string;
  };
  userApprovedOverwrite?: boolean;
}

export interface LyricsDraftResponse {
  ok: true;
  suggestedLyrics: string;
  originalLyricsPreserved: string;
  autoOverwritten: false;
  requiresUserApprovalToApply: true;
  notesAr: string;
  structure: SongStructureAnalysis;
}

/**
 * 1. LyricsService
 * Responsible for Arabic lyrics drafting, Zaffa name personalization, Tashkeel, and rhyme refinement.
 * CRITICAL POLICY: NEVER automatically overwrites user lyrics — always returns `suggestedLyrics`
 * alongside `originalLyricsPreserved` with `requiresUserApprovalToApply: true`.
 */
export class LyricsService {
  async assistLyrics(req: LyricsDraftRequest): Promise<LyricsDraftResponse> {
    const sub = getSubGenreDefinition(req.studioType, req.subGenre);
    const original = (req.existingLyrics || '').trim();

    const zaffaContext =
      req.studioType === 'zaffa' && req.zaffaNames
        ? [
            req.zaffaNames.groomName ? `اسم العريس: ${req.zaffaNames.groomName}` : '',
            req.zaffaNames.brideName ? `اسم العروس: ${req.zaffaNames.brideName}` : '',
            req.zaffaNames.familyName ? `اسم العائلة: ${req.zaffaNames.familyName}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : '';

    const enrichedTopic = [
      `الاستوديو: ${req.studioType === 'zaffa' ? 'زفات وأفراح' : req.studioType === 'song' ? 'أغاني عربية وخليجية' : 'شيلات سعودية وخليجية'}`,
      `النوع الفرعي: ${sub.nameAr}`,
      zaffaContext ? `بيانات الزفة الخاصة: ${zaffaContext}` : '',
      `الموضوع/الفكرة: ${req.topic || sub.nameAr}`,
      'قسّم الكلمات بوضوح إلى [المقدمة]، [الكوبليه ١]، [اللازمة]، [الكوبليه ٢]، و[الخاتمة] مع الحفاظ على الوزن والقافية.',
    ]
      .filter(Boolean)
      .join('\n');

    const mappedMode: 'generate' | 'improve' | 'tashkeel' | 'analyze' =
      req.action === 'tashkeel'
        ? 'tashkeel'
        : req.action === 'improve' || req.action === 'rhyme'
        ? 'improve'
        : req.action === 'zaffa_personalize' && original
        ? 'improve'
        : 'generate';

    const aiRes = await runLyricsAssistant({
      mode: mappedMode,
      description: enrichedTopic,
      lyrics: original || undefined,
      category: sub.nameAr,
      dialect: req.dialect || sub.defaultDialect,
      title: req.topic || sub.nameAr,
    });

    const suggested = (
      (req.action === 'tashkeel' ? aiRes.tashkeelLyrics : aiRes.suggestedLyrics) ||
      aiRes.suggestedLyrics ||
      original
    ).trim();
    const structure = await songStructureService.analyzeStructure({
      lyrics: suggested || original,
      dialect: req.dialect || sub.defaultDialect,
      category: sub.nameAr,
      bpm: sub.defaultBpm,
    });

    const notesAr =
      (Array.isArray(aiRes.improvementNotes) && aiRes.improvementNotes.length > 0
        ? aiRes.improvementNotes.join(' · ')
        : aiRes.meterAnalysis) ||
      'تم تجهيز المسودة المقترحة مع الحفاظ على نصك الأصلي حتى تعتمد التطبيق يدوياً.';

    return {
      ok: true,
      suggestedLyrics: suggested,
      originalLyricsPreserved: original,
      autoOverwritten: false,
      requiresUserApprovalToApply: true,
      notesAr,
      structure,
    };
  }
}

export const lyricsService = new LyricsService();
