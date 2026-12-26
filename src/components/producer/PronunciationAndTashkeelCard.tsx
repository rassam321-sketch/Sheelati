import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Languages,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  analyzeArabicLyricsForLyria,
  ArabicTashkeelAnalysis,
  stripArabicDiacritics,
} from '../../lib/arabicPronunciation';
import {
  getProducerAuthHeaders,
  ProducerSpecClient,
  PronunciationRuleClient,
} from './producerTypes';

interface PronunciationAndTashkeelCardProps {
  spec: ProducerSpecClient;
  onUpdateSpecField: (patch: Partial<ProducerSpecClient>) => void;
}

export const PronunciationAndTashkeelCard: React.FC<PronunciationAndTashkeelCardProps> = ({
  spec,
  onUpdateSpecField,
}) => {
  const activeLyrics = (spec.approvedLyrics || spec.rawLyrics || '').trim();
  const rules = spec.pronunciationRules || [];

  const [wordInput, setWordInput] = useState('');
  const [phoneticInput, setPhoneticInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [checkingServer, setCheckingServer] = useState(false);
  const [serverReport, setServerReport] = useState<ArabicTashkeelAnalysis | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [tashkeelAppliedNotice, setTashkeelAppliedNotice] = useState<string | null>(null);

  const localAnalysis = useMemo(
    () => analyzeArabicLyricsForLyria(activeLyrics, spec.title),
    [activeLyrics, spec.title]
  );

  const analysis = serverReport || localAnalysis;

  const existingRuleKeys = useMemo(
    () => new Set(rules.map((r) => stripArabicDiacritics(r.word.trim()))),
    [rules]
  );

  if (!activeLyrics) return null;

  const handleAddRule = (word: string, phoneticHint: string, noteAr?: string) => {
    const cleanWord = word.trim();
    const cleanPhonetic = phoneticHint.trim();
    if (!cleanWord || !cleanPhonetic) return;

    const key = stripArabicDiacritics(cleanWord);
    const filtered = rules.filter((r) => stripArabicDiacritics(r.word.trim()) !== key);
    const nextRule: PronunciationRuleClient = {
      id: `pr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      word: cleanWord,
      phoneticHint: cleanPhonetic,
      noteAr: noteAr?.trim() || undefined,
    };

    onUpdateSpecField({
      pronunciationRules: [...filtered, nextRule].slice(0, 16),
    });
  };

  const handleRemoveRule = (id: string) => {
    onUpdateSpecField({
      pronunciationRules: rules.filter((r) => r.id !== id),
    });
  };

  const handleRunServerTashkeelCheck = async () => {
    setCheckingServer(true);
    setServerError(null);
    setTashkeelAppliedNotice(null);
    try {
      const headers = await getProducerAuthHeaders();
      const resp = await fetch('/api/producer/lyrics/tashkeel-check', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          lyrics: activeLyrics,
          title: spec.title,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'تعذر تنفيذ فحص التشكيل حالياً.');
      }
      setServerReport(data.analysis);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'تعذر تنفيذ فحص التشكيل.');
    } finally {
      setCheckingServer(false);
    }
  };

  const handleApplySuggestedTashkeel = () => {
    if (!analysis.suggestedTashkeelLyrics || analysis.tashkeelChangedWordsCount === 0) return;
    if (spec.lyricsStatus === 'approved') {
      onUpdateSpecField({
        approvedLyrics: analysis.suggestedTashkeelLyrics,
        rawLyrics: analysis.suggestedTashkeelLyrics,
      });
    } else {
      onUpdateSpecField({
        rawLyrics: analysis.suggestedTashkeelLyrics,
      });
    }
    setTashkeelAppliedNotice(
      `تم تطبيق التشكيل المقترح على ${analysis.tashkeelChangedWordsCount} كلمة دون تغيير أي حرف من الكلمات.`
    );
    setServerReport(null);
  };

  const readinessColor =
    analysis.readinessLevel === 'high'
      ? 'text-emerald-300 border-emerald-500/35 bg-emerald-950/25'
      : analysis.readinessLevel === 'medium'
      ? 'text-[#F2D186] border-[#D4A853]/40 bg-[#1B170D]'
      : 'text-amber-200 border-amber-500/40 bg-amber-950/25';

  return (
    <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] p-5 space-y-4">
      {/* Header + Auto-Tashkeel Readiness Summary */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Languages className="w-4 h-4 text-[#D4A853]" />
            <h3 className="text-sm font-extrabold text-[#F5F2EB]">
              محرر النطق وفحص التشكيل التلقائي (قبل الإنتاج)
            </h3>
          </div>
          <p className="text-[11px] text-[#8E93A2] leading-relaxed">
            تُحقن قواعد النطق تلقائياً في القسم الرابع من برومبت Google Lyria 4 لضبط الأسماء واللهجة دون تغيير حرف من كلماتك المعتمدة.
          </p>
        </div>

        <button
          type="button"
          disabled={checkingServer}
          onClick={handleRunServerTashkeelCheck}
          className="px-3 py-1.5 rounded-lg border border-[#2C3245] bg-[#151924] hover:border-[#D4A853]/70 text-xs font-bold text-[#F0D9A3] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {checkingServer ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4A853]" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#D4A853]" />
          )}
          <span>فحص التشكيل التلقائي ($0)</span>
        </button>
      </div>

      {/* Metrics & Readiness Banner */}
      <div className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1.5 ${readinessColor}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-extrabold inline-flex items-center gap-1.5">
            {analysis.readinessLevel === 'high' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{analysis.readinessLabelAr}</span>
          </span>
          <span className="font-mono text-[11px] tabular-nums">
            تغطية التشكيل: {analysis.diacriticCoveragePct}% · قواعد مفعّلة: {rules.length}
          </span>
        </div>
        <p className="text-[11px] opacity-90">{analysis.summaryAr}</p>
      </div>

      {/* Actionable Warnings */}
      {analysis.warningsAr.length > 0 && (
        <ul className="space-y-1 text-[11px] text-[#CFC8BA] bg-[#0B0D14] border border-[#1E2332] rounded-xl p-3 list-disc list-inside">
          {analysis.warningsAr.map((w, i) => (
            <li key={i} className="leading-relaxed">
              {w}
            </li>
          ))}
        </ul>
      )}

      {serverError && (
        <p className="text-xs text-red-300 bg-red-950/25 border border-red-500/30 rounded-xl px-3 py-2">
          {serverError}
        </p>
      )}

      {tashkeelAppliedNotice && (
        <p className="text-xs text-emerald-300 bg-emerald-950/25 border border-emerald-500/30 rounded-xl px-3 py-2">
          {tashkeelAppliedNotice}
        </p>
      )}

      {/* Optional Safe Tashkeel Suggestion Preview (User MUST click Apply — never auto-mutates approvedLyrics) */}
      {analysis.tashkeelChangedWordsCount > 0 && (
        <div className="rounded-xl border border-[#D4A853]/40 bg-[#16130C] p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#F5DFAA]">
              مقترح تشكيل سريع لـ {analysis.tashkeelChangedWordsCount} مفردة/اسم (اختياري)
            </span>
            <button
              type="button"
              onClick={handleApplySuggestedTashkeel}
              className="px-3 py-1 rounded-lg bg-[#D4A853] hover:bg-[#E4BC6A] text-[#0B0C10] text-[11px] font-extrabold cursor-pointer"
            >
              تطبيق التشكيل المقترح على الكلمات
            </button>
          </div>
          <p className="text-[11px] text-[#D8CDB5] leading-relaxed">
            يُضيف الحركات للأسماء والمفردات التراثية المعروفة فقط دون تغيير أي كلمة أو قافية، ويمكنك أيضاً الإبقاء على كلماتك كما هي والاكتفاء بقواعد النطق أدناه.
          </p>
        </div>
      )}

      {/* One-Click Detected Proper Names / Gulf Word Chips */}
      {analysis.candidates.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold text-[#9B968C]">
            أسماء ومفردات مرصودة في النص — اضغط لإضافتها كقاعدة نطق فورية:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {analysis.candidates.map((cand) => {
              const alreadyAdded = existingRuleKeys.has(cand.normalizedKey);
              return (
                <button
                  key={cand.normalizedKey}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() =>
                    handleAddRule(cand.word, cand.suggestedPhoneticHint, cand.suggestedNoteAr)
                  }
                  title={`${cand.reasonAr} — ${cand.suggestedPhoneticHint}`}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                    alreadyAdded
                      ? 'border-emerald-500/35 bg-emerald-950/25 text-emerald-300 cursor-default'
                      : 'border-[#2A3042] bg-[#141824] hover:border-[#D4A853]/70 text-[#E5DFD2] cursor-pointer'
                  }`}
                >
                  {alreadyAdded ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Plus className="w-3 h-3 text-[#D4A853]" />
                  )}
                  <span>{cand.word}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Custom Pronunciation Rules List */}
      {rules.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold text-[#D4A853]">
            قواعد النطق المعتمدة للعمل ({rules.length}):
          </p>
          <div className="space-y-1.5">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="rounded-xl border border-[#232838] bg-[#0B0D14] px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-[#F5F2EB]">{rule.word}</span>
                    <span className="text-[#4B5268]">←</span>
                    <span dir="ltr" className="font-mono text-[11px] text-[#D4A853] break-all">
                      {rule.phoneticHint}
                    </span>
                  </div>
                  {rule.noteAr && (
                    <p className="text-[11px] text-[#8E93A2]">{rule.noteAr}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveRule(rule.id)}
                  aria-label={`حذف قاعدة النطق لكلمة ${rule.word}`}
                  className="p-1.5 rounded-lg text-[#8E93A2] hover:text-red-300 hover:bg-red-950/30 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Custom Pronunciation Rule Manual Input */}
      <div className="pt-2 border-t border-[#1D2231] space-y-2">
        <p className="text-[11px] font-semibold text-[#9B968C]">
          إضافة قاعدة نطق مخصصة لاسم أو كلمة محددة:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={wordInput}
            onChange={(e) => setWordInput(e.target.value)}
            placeholder="الكلمة العربية (مثلاً: سَطَّام)"
            className="rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
          />
          <input
            type="text"
            dir="ltr"
            value={phoneticInput}
            onChange={(e) => setPhoneticInput(e.target.value)}
            placeholder="Saṭ-ṭaam (doubled ط + AA)"
            className="rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="ملاحظة (اختياري)"
              className="flex-1 min-w-0 rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
            />
            <button
              type="button"
              disabled={!wordInput.trim() || !phoneticInput.trim()}
              onClick={() => {
                handleAddRule(wordInput, phoneticInput, noteInput);
                setWordInput('');
                setPhoneticInput('');
                setNoteInput('');
              }}
              className="px-3 py-2 rounded-xl bg-[#1C2130] border border-[#2C3245] hover:border-[#D4A853]/70 text-[#D4A853] text-xs font-extrabold cursor-pointer disabled:opacity-40 shrink-0"
            >
              إضافة
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
