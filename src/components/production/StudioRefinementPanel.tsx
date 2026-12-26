import React, { useState } from 'react';
import {
  Download,
  History,
  Layers,
  Scissors,
  Sliders,
  Sparkles,
  VolumeX,
} from 'lucide-react';
import { authFetch } from '../../lib/authFetch';

export interface ProductionJobSummary {
  jobId: string;
  studioType: 'shayla' | 'song' | 'zaffa';
  subGenre: string;
  title: string;
  providerId: string;
  providerName: string;
  actualClassification: 'true_melodic_singing' | 'spoken_poetry_tts' | 'instrumental_only';
  isTrueSinging: boolean;
  voiceProfileId: string;
  dialect: string;
  maqam: string;
  bpm: number;
  durationSec: number;
  status: string;
  selectedVariant?: 'A' | 'B' | 'C';
  estimatedCostUsd: number;
  actualCostUsd: number;
  errorMessage?: string;
  createdAt: string;
  concepts: Array<{
    variant: 'A' | 'B' | 'C';
    conceptTitleAr: string;
    melodyDirectionAr: string;
    performanceDirectionAr: string;
    arrangementDirectionAr: string;
    targetBpm: number;
    targetMaqam: string;
    status: string;
    isTrueSinging: boolean;
    canonicalClassification: string;
    audioUrl?: string;
    estimatedCostUsd: number;
    errorMessage?: string;
  }>;
  versions: Array<{
    versionId: string;
    labelAr: string;
    createdAt: string;
    providerId: string;
    operation: string;
    canonicalClassification: string;
    isTrueSinging: boolean;
    notesAr: string;
  }>;
}

interface StudioRefinementPanelProps {
  activeJob: ProductionJobSummary | null;
  selectedVariant: 'A' | 'B' | 'C';
  providerSupportsMultiTurn: boolean;
  providerSupportsStems: boolean;
  vocalBalance?: number;
  onChangeVocalBalance?: (val: number) => void;
  masteringWarmth?: number;
  onChangeMasteringWarmth?: (val: number) => void;
  onJobUpdated: (job: ProductionJobSummary) => void;
  onJumpToStep: (stepNumber: number) => void;
}

export const StudioRefinementPanel: React.FC<StudioRefinementPanelProps> = ({
  activeJob,
  selectedVariant,
  providerSupportsMultiTurn,
  providerSupportsStems,
  vocalBalance: controlledVocalBalance,
  onChangeVocalBalance,
  masteringWarmth: controlledMasteringWarmth,
  onChangeMasteringWarmth,
  onJobUpdated,
  onJumpToStep,
}) => {
  const [startSec, setStartSec] = useState(25);
  const [endSec, setEndSec] = useState(55);
  const [targetStem, setTargetStem] = useState<'vocals' | 'drums' | 'oud' | 'strings' | 'bass'>('oud');
  const [editInstruction, setEditInstruction] = useState('');
  const [internalVocalBalance, setInternalVocalBalance] = useState(82);
  const [internalMasteringWarmth, setInternalMasteringWarmth] = useState(65);
  const vocalBalance = controlledVocalBalance ?? internalVocalBalance;
  const setVocalBalance = (val: number) => {
    setInternalVocalBalance(val);
    onChangeVocalBalance?.(val);
  };
  const masteringWarmth = controlledMasteringWarmth ?? internalMasteringWarmth;
  const setMasteringWarmth = (val: number) => {
    setInternalMasteringWarmth(val);
    onChangeMasteringWarmth?.(val);
  };
  const [busyOp, setBusyOp] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [exportItems, setExportItems] = useState<
    Array<{ kind: string; labelAr: string; availableNow: boolean; downloadUrl?: string; noteAr: string }>
  >([]);

  const runEditOp = async (
    operation:
      | 'inpaint_section'
      | 'extend_song'
      | 'remove_vocals_instrumental'
      | 'isolate_stem'
      | 'swap_stem'
      | 'change_performance_emotion',
    defaultInstructionAr: string
  ) => {
    if (!activeJob) {
      setFeedback({ type: 'error', text: 'أنشئ مهمة توليد (الخطوة ٨) أولاً لاستخدام أدوات التحرير.' });
      return;
    }
    setBusyOp(operation);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/production/jobs/${activeJob.jobId}/edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variant: selectedVariant,
          operation,
          startSec,
          endSec,
          targetStem,
          instructionAr: editInstruction.trim() || defaultInstructionAr,
          instructionEn: defaultInstructionAr,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'تعذر تنفيذ أداة التحرير.');
      if (json.job) onJobUpdated(json.job);
      setFeedback({ type: 'info', text: json.messageAr || 'تم تجهيز طلب التعديل.' });
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'فشل تنفيذ التعديل.' });
    } finally {
      setBusyOp(null);
    }
  };

  const loadExportManifest = async () => {
    if (!activeJob) return;
    setBusyOp('export');
    try {
      const res = await authFetch(
        `/api/production/jobs/${activeJob.jobId}/export?variant=${selectedVariant}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'تعذر تحميل خيارات التصدير.');
      setExportItems(json.items || []);
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'تعذر تحميل التصدير.' });
    } finally {
      setBusyOp(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Quick Core Re-Direction Shortcuts */}
      <div className="rounded-xl bg-[#10131B] border border-[#222634] p-4 space-y-3">
        <h4 className="text-sm font-bold text-[#F5F2EB]">تعديل العناصر الأساسية للمشروع</h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: 'تغيير صوت المغني', step: 4 },
            { label: 'تغيير الكلمات والمقاطع', step: 2 },
            { label: 'تغيير الأسلوب الموسيقي', step: 5 },
            { label: 'تغيير المقام والإيقاع', step: 6 },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => onJumpToStep(btn.step)}
              className="px-3 py-2 rounded-lg bg-[#161A24] hover:bg-[#1E2432] border border-[#262B3A] text-xs font-medium text-[#E5E0D5] cursor-pointer whitespace-nowrap"
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Multi-Turn Section Inpainting, Extension, Instrumental & Stems (Lyria 4) */}
      <div className="rounded-xl bg-[#10131B] border border-[#222634] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-[#F5F2EB]">
              أدوات التحرير الاستوديوي متعدد الجولات (مع الحفاظ على هوية الصوت)
            </h4>
            <p className="text-xs text-[#9B968C] mt-0.5">
              {providerSupportsMultiTurn
                ? 'مدعومة عبر Google Lyria 4 (تعديل مقطع، تمديد، نسخة بدون غناء، وفصل مسارات Stems).'
                : 'المزود المختار لا يدعم التعديل متعدد الجولات — اختر Google Lyria 4 لتفعيلها.'}
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#D4A853]">
            النسخة المختارة: {selectedVariant}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs text-[#A9A295]">
            <span>بداية المقطع (ثانية)</span>
            <input
              type="number"
              min={0}
              max={290}
              value={startSec}
              onChange={(e) => setStartSec(Number(e.target.value) || 0)}
              className="w-full rounded-lg bg-[#0B0D13] border border-[#242836] px-3 py-2 font-mono text-sm tabular-nums text-[#F5F2EB]"
            />
          </label>
          <label className="space-y-1 text-xs text-[#A9A295]">
            <span>نهاية المقطع (ثانية)</span>
            <input
              type="number"
              min={5}
              max={300}
              value={endSec}
              onChange={(e) => setEndSec(Number(e.target.value) || 30)}
              className="w-full rounded-lg bg-[#0B0D13] border border-[#242836] px-3 py-2 font-mono text-sm tabular-nums text-[#F5F2EB]"
            />
          </label>
          <label className="space-y-1 text-xs text-[#A9A295]">
            <span>المسار الآلي (Stem)</span>
            <select
              value={targetStem}
              onChange={(e) =>
                setTargetStem(e.target.value as 'vocals' | 'drums' | 'oud' | 'strings' | 'bass')
              }
              className="w-full rounded-lg bg-[#0B0D13] border border-[#242836] px-3 py-2 text-sm text-[#F5F2EB]"
            >
              <option value="vocals">الغناء الرئيسي (Vocals)</option>
              <option value="oud">العود الشرقي (Oud)</option>
              <option value="drums">الإيقاع والدفوف (Percussion)</option>
              <option value="strings">الوتريات (Strings)</option>
              <option value="bass">البيس (Bass)</option>
            </select>
          </label>
        </div>

        <input
          type="text"
          value={editInstruction}
          onChange={(e) => setEditInstruction(e.target.value)}
          placeholder="ملاحظة توجيهية للتعديل (مثال: ارفع الإحساس الطربي في اللازمة أو أضف دخلة عود هادئة في المقدمة)"
          className="w-full rounded-lg bg-[#0B0D13] border border-[#242836] px-3.5 py-2.5 text-sm text-[#F5F2EB]"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <button
            type="button"
            disabled={busyOp !== null}
            onClick={() => runEditOp('inpaint_section', 'إعادة توليد المقطع الزمني المحدد بنفس الصوت')}
            className="px-3.5 py-2.5 rounded-lg bg-[#171B26] hover:bg-[#202636] border border-[#282E40] text-xs font-semibold text-[#F5F2EB] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5 text-[#D4A853]" />
            <span>إعادة توليد مقطع محدد</span>
          </button>

          <button
            type="button"
            disabled={busyOp !== null}
            onClick={() => runEditOp('extend_song', 'تمديد الأغنية بمقطع إضافي وخاتمة احترافية')}
            className="px-3.5 py-2.5 rounded-lg bg-[#171B26] hover:bg-[#202636] border border-[#282E40] text-xs font-semibold text-[#F5F2EB] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#D4A853]" />
            <span>تمديد الأغنية (Extend)</span>
          </button>

          <button
            type="button"
            disabled={busyOp !== null}
            onClick={() =>
              runEditOp('remove_vocals_instrumental', 'توليد نسخة موسيقية خالصة بدون غناء')
            }
            className="px-3.5 py-2.5 rounded-lg bg-[#171B26] hover:bg-[#202636] border border-[#282E40] text-xs font-semibold text-[#F5F2EB] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <VolumeX className="w-3.5 h-3.5 text-[#D4A853]" />
            <span>نسخة موسيقية بدون غناء</span>
          </button>

          <button
            type="button"
            disabled={busyOp !== null || !providerSupportsStems}
            onClick={() => runEditOp('isolate_stem', `عزل مسار (${targetStem}) للتوزيع والمكساج`)}
            className="px-3.5 py-2.5 rounded-lg bg-[#171B26] hover:bg-[#202636] border border-[#282E40] text-xs font-semibold text-[#F5F2EB] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            <Layers className="w-3.5 h-3.5 text-[#D4A853]" />
            <span>فصل المسار (Stems)</span>
          </button>

          <button
            type="button"
            disabled={busyOp !== null}
            onClick={() =>
              runEditOp('change_performance_emotion', 'تعديل الإحساس والأداء الصوتي مع الحفاظ على الكلمات')
            }
            className="px-3.5 py-2.5 rounded-lg bg-[#171B26] hover:bg-[#202636] border border-[#282E40] text-xs font-semibold text-[#F5F2EB] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-[#D4A853]" />
            <span>تعديل الأداء والإحساس</span>
          </button>

          <button
            type="button"
            disabled={busyOp !== null || !activeJob}
            onClick={loadExportManifest}
            className="px-3.5 py-2.5 rounded-lg bg-[#D4A853] hover:bg-[#E1BA68] text-[#0B0C10] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>فحص خيارات التصدير والماسترنغ</span>
          </button>
        </div>

        {/* Vocal/Music Balance & Final Mastering Targets */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#1D212D]">
          <label className="space-y-1.5 text-xs text-[#A9A295]">
            <div className="flex items-center justify-between">
              <span>موازنة صوت المغني مقابل الموسيقى</span>
              <span className="font-mono tabular-nums text-[#D4A853]">{vocalBalance}%</span>
            </div>
            <input
              type="range"
              min={40}
              max={100}
              value={vocalBalance}
              onChange={(e) => setVocalBalance(Number(e.target.value))}
              className="w-full accent-[#D4A853]"
            />
          </label>
          <label className="space-y-1.5 text-xs text-[#A9A295]">
            <div className="flex items-center justify-between">
              <span>عمق ودفء الماسترنغ النهائي</span>
              <span className="font-mono tabular-nums text-[#D4A853]">{masteringWarmth}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              value={masteringWarmth}
              onChange={(e) => setMasteringWarmth(Number(e.target.value))}
              className="w-full accent-[#D4A853]"
            />
          </label>
        </div>

        {feedback && (
          <div
            className={`rounded-lg px-3.5 py-2.5 text-xs border ${
              feedback.type === 'error'
                ? 'bg-red-950/25 border-red-500/30 text-red-200'
                : 'bg-[#17150F] border-[#D4A853]/35 text-[#EFE7D4]'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Export Manifest */}
      {exportItems.length > 0 && (
        <div className="rounded-xl bg-[#10131B] border border-[#222634] p-4 space-y-3">
          <h4 className="text-sm font-bold text-[#F5F2EB]">حزم التصدير النهائي</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {exportItems.map((item) => (
              <div
                key={item.kind}
                className="rounded-lg bg-[#0B0D13] border border-[#1E222F] p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F5F2EB]">{item.labelAr}</p>
                  <p className="text-[11px] text-[#8E93A2] mt-0.5">{item.noteAr}</p>
                </div>
                {item.availableNow && item.downloadUrl ? (
                  <a
                    href={item.downloadUrl}
                    download
                    className="px-3 py-1.5 rounded-lg bg-[#D4A853] text-[#0B0C10] text-xs font-bold whitespace-nowrap"
                  >
                    تنزيل
                  </a>
                ) : (
                  <span className="text-[11px] text-[#8A8F9E] whitespace-nowrap">بانتظار التوليد</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Version History */}
      {activeJob && activeJob.versions.length > 0 && (
        <div className="rounded-xl bg-[#10131B] border border-[#222634] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F5F2EB]">
            <History className="w-4 h-4 text-[#D4A853]" />
            <span>سجل إصدارات المشروع ({activeJob.versions.length})</span>
          </div>
          <div className="space-y-2">
            {activeJob.versions.map((v) => (
              <div
                key={v.versionId}
                className="rounded-lg bg-[#0B0D13] border border-[#1E222F] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#F5F2EB]">{v.labelAr}</span>
                  <span className="text-[#8E93A2] mx-2">·</span>
                  <span className="text-[#A9A295]">{v.notesAr}</span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[#7C808E]">
                  {new Date(v.createdAt).toLocaleTimeString('ar-SA', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
