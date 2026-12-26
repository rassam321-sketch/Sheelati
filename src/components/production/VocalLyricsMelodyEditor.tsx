import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
  Wand2,
} from 'lucide-react';
import { authFetch } from '../../lib/authFetch';

export type StudioType = 'shayla' | 'song' | 'zaffa';
export type SongSectionKind = 'intro' | 'verse' | 'chorus' | 'bridge' | 'response' | 'outro';

export interface EditableSongSection {
  id: string;
  kind: SongSectionKind;
  labelAr: string;
  labelEn: string;
  lines: string[];
  estimatedSec: number;
}

export interface StructureAnalysisSummary {
  detectedDialectAr: string;
  estimatedMeterAr: string;
  rhymePatternAr: string;
  lineCount: number;
  wordCount: number;
  avgSyllablesPerLine: number;
  totalEstimatedDurationSec: number;
  sections: EditableSongSection[];
  pronunciationAmbiguities: Array<{
    word: string;
    lineNumber: number;
    reasonAr: string;
    suggestedDiacritic: string;
  }>;
  suggestedTashkeelLyrics: string;
  cadenceNotesAr: string;
}

interface VocalLyricsMelodyEditorProps {
  studioType: StudioType;
  subGenre: string;
  subGenreLabelAr: string;
  dialect: string;
  mood: string;
  bpm: number;
  lyrics: string;
  onChangeLyrics: (next: string) => void;
  zaffaNames: { groomName: string; brideName: string; familyName: string };
  onChangeZaffaNames: (next: { groomName: string; brideName: string; familyName: string }) => void;
  useApprovedTashkeel: boolean;
  onToggleApprovedTashkeel: (val: boolean) => void;
  analysis: StructureAnalysisSummary | null;
  onAnalysisChange: (next: StructureAnalysisSummary | null) => void;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

const SECTION_OPTIONS: Array<{ kind: SongSectionKind; labelAr: string }> = [
  { kind: 'intro', labelAr: 'المقدمة' },
  { kind: 'verse', labelAr: 'كوبليه' },
  { kind: 'chorus', labelAr: 'اللازمة' },
  { kind: 'bridge', labelAr: 'جسر لحني' },
  { kind: 'response', labelAr: 'رد جماعي' },
  { kind: 'outro', labelAr: 'الخاتمة' },
];

export const VocalLyricsMelodyEditor: React.FC<VocalLyricsMelodyEditorProps> = ({
  studioType,
  subGenre,
  subGenreLabelAr,
  dialect,
  mood,
  bpm,
  lyrics,
  onChangeLyrics,
  zaffaNames,
  onChangeZaffaNames,
  useApprovedTashkeel,
  onToggleApprovedTashkeel,
  analysis,
  onAnalysisChange,
  isAuthenticated,
  onRequireAuth,
}) => {
  const [topic, setTopic] = useState('');
  const [lyricsLocked, setLyricsLocked] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [pendingSuggestion, setPendingSuggestion] = useState<{
    text: string;
    notesAr: string;
    actionLabel: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runAssist = async (
    action: 'generate' | 'improve' | 'tashkeel' | 'rhyme' | 'zaffa_personalize',
    actionLabel: string
  ) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setErrorMsg(null);
    setBusyAction(action);
    try {
      const res = await authFetch('/api/production/lyrics/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studioType,
          subGenre,
          action,
          topic: topic.trim() || subGenreLabelAr,
          existingLyrics: lyrics,
          dialect,
          mood,
          zaffaNames: studioType === 'zaffa' ? zaffaNames : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'تعذر تشغيل مساعد الكلمات.');
      if (json.structure) {
        onAnalysisChange(json.structure);
      }
      setPendingSuggestion({
        text: json.suggestedLyrics || '',
        notesAr: json.notesAr || '',
        actionLabel,
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة الكلمات.');
    } finally {
      setBusyAction(null);
    }
  };

  const runStructureAnalyze = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!lyrics.trim()) {
      setErrorMsg('اكتب الكلمات أولاً لتحليل المقاطع والبحر والقافية والنطق.');
      return;
    }
    setErrorMsg(null);
    setBusyAction('analyze');
    try {
      const res = await authFetch('/api/production/structure/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lyrics,
          dialect,
          category: subGenreLabelAr,
          bpm,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'تعذر تحليل بنية العمل.');
      onAnalysisChange(json.analysis);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'فشل تحليل بنية الكلمات.');
    } finally {
      setBusyAction(null);
    }
  };

  const insertSectionTag = (kind: SongSectionKind, labelAr: string) => {
    const tag = `[${labelAr}]`;
    const prefix = lyrics.trim() ? `${lyrics.trim()}\n\n` : '';
    onChangeLyrics(`${prefix}${tag}\n`);
  };

  const handleUpdateSectionLines = (secIdx: number, nextLinesText: string) => {
    if (!analysis) return;
    const nextSections = analysis.sections.map((sec, i) =>
      i === secIdx
        ? {
            ...sec,
            lines: nextLinesText.split('\n').map((l) => l.trim()).filter(Boolean),
          }
        : sec
    );
    onAnalysisChange({ ...analysis, sections: nextSections });
    const rebuilt = nextSections
      .filter((s) => s.lines.length > 0)
      .map((s) => `[${s.labelAr}]\n${s.lines.join('\n')}`)
      .join('\n\n');
    onChangeLyrics(rebuilt);
  };

  const handleRemoveSection = (secIdx: number) => {
    if (!analysis) return;
    const nextSections = analysis.sections.filter((_, i) => i !== secIdx);
    onAnalysisChange({ ...analysis, sections: nextSections });
  };

  return (
    <div className="space-y-5">
      {/* Zaffa Personalization Fields (Zaffat Studio only) */}
      {studioType === 'zaffa' && (
        <div className="rounded-xl bg-[#12151E] border border-[#242836] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[#F5F2EB]">
              بيانات تخصيص الزفة بأسماء العروسين والعائلة
            </h4>
            <span className="text-xs text-[#9B968C]">
              تُدمج في المسودة المقترحة فقط بعد موافقتك
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs text-[#A9A295]">
              <span>اسم العريس</span>
              <input
                type="text"
                value={zaffaNames.groomName}
                onChange={(e) => onChangeZaffaNames({ ...zaffaNames, groomName: e.target.value })}
                placeholder="مثال: عبد العزيز"
                className="w-full rounded-lg bg-[#0B0D13] border border-[#252A38] px-3 py-2 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
              />
            </label>
            <label className="space-y-1 text-xs text-[#A9A295]">
              <span>اسم العروس</span>
              <input
                type="text"
                value={zaffaNames.brideName}
                onChange={(e) => onChangeZaffaNames({ ...zaffaNames, brideName: e.target.value })}
                placeholder="مثال: نورة"
                className="w-full rounded-lg bg-[#0B0D13] border border-[#252A38] px-3 py-2 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
              />
            </label>
            <label className="space-y-1 text-xs text-[#A9A295]">
              <span>اسم العائلة / القبيلة (اختياري)</span>
              <input
                type="text"
                value={zaffaNames.familyName}
                onChange={(e) => onChangeZaffaNames({ ...zaffaNames, familyName: e.target.value })}
                placeholder="مثال: آل سعود / آل رشيد"
                className="w-full rounded-lg bg-[#0B0D13] border border-[#252A38] px-3 py-2 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
              />
            </label>
          </div>
        </div>
      )}

      {/* AI Lyrics Prompt Bar + Strict User-Lyrics Lock */}
      <div className="rounded-xl bg-[#12151E] border border-[#242836] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#9B968C]">
            اكتب كلماتك يدوياً أو اطلب مساعدة الذكاء الاصطناعي —{' '}
            <strong className="text-[#F5F2EB]">لن يُعدّل النظام نصك تلقائياً دون موافقتك.</strong>
          </div>
          <button
            type="button"
            onClick={() => setLyricsLocked((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              lyricsLocked
                ? 'bg-[#1A1811] border-[#D4A853]/40 text-[#D4A853]'
                : 'bg-[#171A24] border-[#2A2E3D] text-[#A9A295]'
            }`}
          >
            {lyricsLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{lyricsLocked ? 'قفل حماية النص الأصلي مفعّل' : 'التعديل المباشر مفتوح'}</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={
              studioType === 'zaffa'
                ? 'صف أجواء الزفة ومشاعرها (مثال: دخول ملكي ناعم باسم العروسين مع ترحيب بالحضور)'
                : studioType === 'song'
                ? 'صف موضوع الأغنية وإحساسها (مثال: شوق مسائي خليجي دافئ بروح طربية)'
                : 'صف موضوع الشيلة ومناسبتها (مثال: فخر وترحيب بالضيوف بأسلوب نجدي أصيل)'
            }
            className="flex-1 rounded-lg bg-[#0B0D13] border border-[#252A38] px-3.5 py-2.5 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
          />
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              runAssist(
                studioType === 'zaffa' ? 'zaffa_personalize' : 'generate',
                'توليد مسودة كلمات مقترحة'
              )
            }
            className="px-4 py-2.5 rounded-lg bg-[#D4A853] hover:bg-[#E1BA68] text-[#0B0C10] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>{busyAction === 'generate' || busyAction === 'zaffa_personalize' ? 'جارٍ الصياغة...' : 'توليد مسودة بالذكاء الاصطناعي'}</span>
          </button>
        </div>

        {/* Section Tag Quick Insertion & Analysis Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1E222E]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#7F8494] me-1">إدراج قسم:</span>
            {SECTION_OPTIONS.map((opt) => (
              <button
                key={opt.kind}
                type="button"
                onClick={() => insertSectionTag(opt.kind, opt.labelAr)}
                className="px-2.5 py-1 rounded-md bg-[#181C26] hover:bg-[#222736] text-[11px] font-medium text-[#D6D2C8] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3 text-[#D4A853]" />
                <span>{opt.labelAr}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busyAction !== null || !lyrics.trim()}
              onClick={() => runAssist('rhyme', 'اقتراح ضبط القافية والوزن')}
              className="px-2.5 py-1.5 rounded-md border border-[#272B39] bg-[#141822] hover:border-[#D4A853]/50 text-xs text-[#E5E0D5] cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              ضبط القافية والوزن
            </button>
            <button
              type="button"
              disabled={busyAction !== null || !lyrics.trim()}
              onClick={() => runAssist('tashkeel', 'اقتراح التشكيل والنطق')}
              className="px-2.5 py-1.5 rounded-md border border-[#272B39] bg-[#141822] hover:border-[#D4A853]/50 text-xs text-[#E5E0D5] cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              اقتراح التشكيل
            </button>
            <button
              type="button"
              disabled={busyAction !== null || !lyrics.trim()}
              onClick={runStructureAnalyze}
              className="px-3 py-1.5 rounded-md bg-[#1F2433] hover:bg-[#293044] text-xs font-semibold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#D4A853]" />
              <span>{busyAction === 'analyze' ? 'جارٍ التحليل...' : 'تحليل المقاطع والبحر والنطق'}</span>
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-500/30 bg-red-950/25 px-3.5 py-2.5 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Pending AI Suggestion Drawer — NEVER overwrites without explicit user approval! */}
      {pendingSuggestion && (
        <div className="rounded-xl border border-[#D4A853]/45 bg-[#17150F] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#D4A853]">{pendingSuggestion.actionLabel}</p>
              <p className="text-xs text-[#B8B0A0] mt-0.5">{pendingSuggestion.notesAr}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onChangeLyrics(pendingSuggestion.text);
                  setPendingSuggestion(null);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#D4A853] hover:bg-[#E3BA66] text-[#0B0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>اعتماد وتطبيق المقترح</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingSuggestion(null)}
                className="px-3 py-1.5 rounded-lg border border-[#2F2A1F] text-xs text-[#A9A295] hover:text-[#F5F2EB] cursor-pointer whitespace-nowrap"
              >
                إبقاء نصي الأصلي
              </button>
            </div>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-[#F5F2EB] bg-[#0D0F14] rounded-lg p-3.5 border border-[#262319] max-h-60 overflow-y-auto">
            {pendingSuggestion.text}
          </pre>
        </div>
      )}

      {/* Main Manual Lyrics Textarea */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-[#9B968C]">
          <span>نص العمل الغنائي الكامل (محفوظ كما تكتبه حرفياً)</span>
          <span className="font-mono tabular-nums">
            {lyrics.trim() ? lyrics.trim().split(/\s+/).length : 0} كلمة · {lyrics.length} حرف
          </span>
        </div>
        <textarea
          rows={9}
          value={lyrics}
          onChange={(e) => onChangeLyrics(e.target.value)}
          placeholder={`[المقدمة]\nاكتب مطلع القصيدة أو الأغنية هنا...\n\n[اللازمة]\nالبيت المتكرر الرئيسي...\n\n[الكوبليه ١]\nالأبيات التفصيلية...\n\n[الخاتمة]\nقفلة العمل الغنائي...`}
          className="w-full rounded-xl bg-[#0D1017] border border-[#242836] p-4 text-sm leading-8 text-[#F5F2EB] focus:outline-none focus:border-[#D4A853] resize-y"
        />
      </div>

      {/* Analyzed Structure, Meter, Rhyme & Pronunciation Ambiguities */}
      {analysis && (
        <div className="rounded-xl bg-[#10131B] border border-[#222634] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1D212D]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A9A295]">
              <span>
                اللهجة المكتشفة: <strong className="text-[#F5F2EB]">{analysis.detectedDialectAr}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                البحر/الوزن: <strong className="text-[#F5F2EB]">{analysis.estimatedMeterAr}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                القافية: <strong className="text-[#F5F2EB]">{analysis.rhymePatternAr}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                مدة تقديرية: <strong className="text-[#D4A853]">{analysis.totalEstimatedDurationSec}ث</strong>
              </span>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#D6D2C8] cursor-pointer">
              <input
                type="checkbox"
                checked={useApprovedTashkeel}
                onChange={(e) => onToggleApprovedTashkeel(e.target.checked)}
                className="accent-[#D4A853]"
              />
              <span>إرسال التشكيل المقترح للمحرك الصوتي</span>
            </label>
          </div>

          {/* Interactive Section Cards */}
          {analysis.sections.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {analysis.sections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="rounded-lg bg-[#0B0D13] border border-[#1E222F] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#D4A853]">
                      {sec.labelAr}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] tabular-nums text-[#8A8F9E]">
                        ~{sec.estimatedSec}ث
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSection(idx)}
                        title="حذف القسم"
                        className="text-[#7C808E] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={Math.max(2, sec.lines.length)}
                    value={sec.lines.join('\n')}
                    onChange={(e) => handleUpdateSectionLines(idx, e.target.value)}
                    className="w-full bg-transparent text-xs leading-6 text-[#EAE5DA] focus:outline-none resize-none"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Pronunciation Ambiguities */}
          {analysis.pronunciationAmbiguities.length > 0 && (
            <div className="pt-2 border-t border-[#1D212D] space-y-1.5">
              <p className="text-xs font-semibold text-[#D4A853]">
                تنبيهات النطق والتشكيل ({analysis.pronunciationAmbiguities.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {analysis.pronunciationAmbiguities.map((amb, i) => (
                  <div
                    key={`${amb.word}_${i}`}
                    className="text-xs text-[#B6B0A3] bg-[#0B0D13] border border-[#1E222F] rounded-lg px-3 py-2"
                  >
                    <span className="font-bold text-[#F5F2EB]">{amb.word}</span>
                    <span className="mx-1.5 text-[#D4A853]">← {amb.suggestedDiacritic}</span>
                    <span className="text-[#8E93A2]">({amb.reasonAr})</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
