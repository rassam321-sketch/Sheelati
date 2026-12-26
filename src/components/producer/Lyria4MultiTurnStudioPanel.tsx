import React, { useEffect, useState } from 'react';
import {
  Clock,
  FileEdit,
  Layers,
  Loader2,
  Lock,
  PlusCircle,
  Scissors,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  Lyria4StemActionClient,
  Lyria4StemTargetClient,
  Lyria4StudioEditOperationClient,
  Lyria4StudioEditPayloadClient,
  PreviewSlotNumber,
  ProducerPreviewClient,
} from './producerTypes';

interface Lyria4MultiTurnStudioPanelProps {
  activePreview: ProducerPreviewClient;
  trackDurationSec: number;
  busy: boolean;
  onRunLyria4Edit: (payload: Lyria4StudioEditPayloadClient) => Promise<void>;
}

const OP_TABS: Array<{
  id: Lyria4StudioEditOperationClient;
  labelAr: string;
  hintAr: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'inpaint_section',
    labelAr: 'تعديل مقطع زمني',
    hintAr: 'إعادة إنتاج مقطع محدد (ثانية:دقيقة) مع الحفاظ التام على بقية العمل',
    Icon: Scissors,
  },
  {
    id: 'extend_song',
    labelAr: 'تمديد العمل',
    hintAr: 'تمديد النهاية أو إضافة مقدمة جديدة متصلة حتى 5 دقائق',
    Icon: PlusCircle,
  },
  {
    id: 'stem_edit',
    labelAr: 'الآلات والمسارات',
    hintAr: 'عزل، إزالة، إضافة، أو استبدال الطبول أو العود أو الكورال أو الصوت',
    Icon: Layers,
  },
  {
    id: 'edit_lyrics_section',
    labelAr: 'تعديل كلمات مقطع',
    hintAr: 'تغيير كلمات مقطع محدد بنفس نبرة المغني واللحن الأصلي',
    Icon: FileEdit,
  },
];

const STEM_ACTIONS: Array<{ id: Lyria4StemActionClient; labelAr: string }> = [
  { id: 'add', labelAr: 'إضافة / تعزيز' },
  { id: 'remove', labelAr: 'إزالة' },
  { id: 'isolate', labelAr: 'عزل المسار' },
  { id: 'swap', labelAr: 'استبدال' },
];

const STEM_TARGETS: Array<{ id: Lyria4StemTargetClient; labelAr: string }> = [
  { id: 'drums', labelAr: 'الطبول والدفوف' },
  { id: 'vocals', labelAr: 'الصوت الرئيسي' },
  { id: 'chorus', labelAr: 'الكورال والردّات' },
  { id: 'oud', labelAr: 'العود الخليجي' },
  { id: 'strings', labelAr: 'الوتريات' },
  { id: 'bass', labelAr: 'البيس والعمق' },
];

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const Lyria4MultiTurnStudioPanel: React.FC<Lyria4MultiTurnStudioPanelProps> = ({
  activePreview,
  trackDurationSec,
  busy,
  onRunLyria4Edit,
}) => {
  const maxDur = Math.max(30, Math.min(300, Math.round(trackDurationSec || 120)));
  const hasLiveInteraction = Boolean(
    activePreview.providerInteractionId &&
      activePreview.isTrueLyriaAudio &&
      !activePreview.isMockTest &&
      activePreview.providerModel === 'lyria-4'
  );

  const [operation, setOperation] = useState<Lyria4StudioEditOperationClient>('inpaint_section');
  const [startSec, setStartSec] = useState<number>(15);
  const [endSec, setEndSec] = useState<number>(Math.min(45, maxDur));
  const [extendDirection, setExtendDirection] = useState<'append' | 'prepend'>('append');
  const [stemAction, setStemAction] = useState<Lyria4StemActionClient>('add');
  const [targetStem, setTargetStem] = useState<Lyria4StemTargetClient>('drums');
  const [useStemWindow, setUseStemWindow] = useState<boolean>(false);
  const [instructionAr, setInstructionAr] = useState<string>('');
  const [updatedLyrics, setUpdatedLyrics] = useState<string>('');
  const [targetSlot, setTargetSlot] = useState<PreviewSlotNumber>(
    activePreview.slotNumber === 1 ? 2 : activePreview.slotNumber === 2 ? 3 : 2
  );
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setEndSec((prev) => Math.min(Math.max(prev, startSec + 5), maxDur));
  }, [maxDur, startSec]);

  useEffect(() => {
    setConfirmOpen(false);
    setValidationError(null);
  }, [operation, activePreview.previewId]);

  const validateBeforeConfirm = (): boolean => {
    setValidationError(null);
    if (!hasLiveInteraction || !activePreview.providerInteractionId) {
      setValidationError('تتوفر أدوات الاستوديو متعددة الأدوار تلقائياً على أي تسجيل غنائي فعلي من Google Lyria 4.');
      return false;
    }
    if (operation === 'inpaint_section' || operation === 'edit_lyrics_section') {
      if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) {
        setValidationError('يجب أن تكون ثانية النهاية أكبر من ثانية البداية.');
        return false;
      }
      if (endSec - startSec < 3) {
        setValidationError('يفضّل أن لا تقل مدة المقطع المحدد عن 3 ثوانٍ لضمان سلاسة الدمج.');
        return false;
      }
    }
    if (operation === 'edit_lyrics_section' && updatedLyrics.trim().length < 6) {
      setValidationError('يرجى كتابة الكلمات العربية الجديدة للمقطع المحدد.');
      return false;
    }
    return true;
  };

  const handleOpenConfirm = () => {
    if (!validateBeforeConfirm()) return;
    setConfirmOpen(true);
  };

  const handleExecuteEdit = async () => {
    if (!activePreview.providerInteractionId) return;
    setConfirmOpen(false);
    await onRunLyria4Edit({
      previousInteractionId: activePreview.providerInteractionId,
      operation,
      startSec:
        operation === 'inpaint_section' ||
        operation === 'edit_lyrics_section' ||
        (operation === 'stem_edit' && useStemWindow)
          ? startSec
          : undefined,
      endSec:
        operation === 'inpaint_section' ||
        operation === 'edit_lyrics_section' ||
        (operation === 'stem_edit' && useStemWindow)
          ? endSec
          : undefined,
      extendDirection: operation === 'extend_song' ? extendDirection : undefined,
      stemAction: operation === 'stem_edit' ? stemAction : undefined,
      targetStem: operation === 'stem_edit' ? targetStem : undefined,
      instructionAr: instructionAr.trim() || undefined,
      updatedLyrics:
        operation === 'edit_lyrics_section' ||
        operation === 'inpaint_section' ||
        operation === 'extend_song'
          ? updatedLyrics.trim() || undefined
          : undefined,
      previewSlot: targetSlot,
    });
  };

  const activeTabMeta = OP_TABS.find((t) => t.id === operation) || OP_TABS[0];

  return (
    <div className="rounded-2xl border border-[#252B3C] bg-[#0F121B] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#D4A853]" />
          <h3 className="text-sm font-extrabold text-[#F5F2EB]">
            استوديو التعديل متعدد الأدوار — Google Lyria 4
          </h3>
        </div>
        {hasLiveInteraction ? (
          <span className="text-[11px] font-mono text-emerald-300 bg-emerald-950/35 border border-emerald-500/30 px-2.5 py-0.5 rounded-lg">
            جلسة متصلة: {activePreview.providerInteractionId?.slice(0, 14)}…
          </span>
        ) : (
          <span className="text-[11px] text-[#A9A295] inline-flex items-center gap-1">
            <Lock className="w-3 h-3 text-[#D4A853]" />
            <span>يتفعّل تلقائياً بعد أول تسجيل فعلي من Lyria 4</span>
          </span>
        )}
      </div>

      {/* 4 Official Lyria 4 Multi-Turn Capability Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {OP_TABS.map(({ id, labelAr, Icon }) => {
          const selected = operation === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setOperation(id)}
              className={`rounded-xl border px-3 py-2.5 text-xs font-bold flex flex-col items-start gap-1.5 transition-colors cursor-pointer ${
                selected
                  ? 'border-[#D4A853] bg-[#1B170F] text-[#F5DFAA]'
                  : 'border-[#222737] bg-[#121622] text-[#C8C3B8] hover:border-[#D4A853]/50'
              }`}
            >
              <Icon className={`w-4 h-4 ${selected ? 'text-[#D4A853]' : 'text-[#8E93A2]'}`} />
              <span>{labelAr}</span>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-[#9B968C] leading-relaxed">{activeTabMeta.hintAr}</p>

      {/* Operation-Specific Controls */}
      <div className="rounded-xl border border-[#1E2332] bg-[#0B0D14] p-4 space-y-3.5 text-xs">
        {/* Time Window Picker for Inpaint, Targeted Lyric Edit, or Optional Stem Window */}
        {(operation === 'inpaint_section' || operation === 'edit_lyrics_section') && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#E5DFD2] inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#D4A853]" />
                <span>النطاق الزمني للتعديل (M:SS)</span>
              </span>
              <span className="font-mono font-bold text-[#D4A853] tabular-nums" dir="ltr">
                {formatSec(startSec)} – {formatSec(endSec)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#8E93A2] mb-1">البداية (ثانية)</label>
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, maxDur - 3)}
                  value={startSec}
                  onChange={(e) => setStartSec(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-[#262B3A] bg-[#0F121B] px-3 py-2 text-[#F5F2EB] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8E93A2] mb-1">النهاية (ثانية)</label>
                <input
                  type="number"
                  min={startSec + 3}
                  max={maxDur}
                  value={endSec}
                  onChange={(e) => setEndSec(Math.min(maxDur, Number(e.target.value) || startSec + 5))}
                  className="w-full rounded-lg border border-[#262B3A] bg-[#0F121B] px-3 py-2 text-[#F5F2EB] font-mono tabular-nums"
                />
              </div>
            </div>
          </div>
        )}

        {/* Extend Song Controls */}
        {operation === 'extend_song' && (
          <div className="space-y-2">
            <span className="block text-[11px] font-bold text-[#E5DFD2]">اتجاه التمديد:</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setExtendDirection('append')}
                className={`rounded-xl border px-3 py-2.5 text-start font-bold cursor-pointer ${
                  extendDirection === 'append'
                    ? 'border-[#D4A853] bg-[#1B170F] text-[#F5DFAA]'
                    : 'border-[#252A3A] bg-[#111520] text-[#C8C3B8]'
                }`}
              >
                <div>تمديد النهاية (Append)</div>
                <div className="text-[10px] font-normal text-[#9B968C] mt-0.5">
                  إضافة مقطع وخاتمة جديدة بعد نهاية العمل
                </div>
              </button>
              <button
                type="button"
                onClick={() => setExtendDirection('prepend')}
                className={`rounded-xl border px-3 py-2.5 text-start font-bold cursor-pointer ${
                  extendDirection === 'prepend'
                    ? 'border-[#D4A853] bg-[#1B170F] text-[#F5DFAA]'
                    : 'border-[#252A3A] bg-[#111520] text-[#C8C3B8]'
                }`}
              >
                <div>إضافة مقدمة (Prepend)</div>
                <div className="text-[10px] font-normal text-[#9B968C] mt-0.5">
                  بناء مقدمة تمهيدية قبل الثانية 0:00
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Stem Isolation / Remove / Add / Swap Controls */}
        {operation === 'stem_edit' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#8E93A2] mb-1">الإجراء على المسار</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {STEM_ACTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setStemAction(a.id)}
                      className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        stemAction === a.id
                          ? 'border-[#D4A853] bg-[#D4A853] text-[#0B0C10]'
                          : 'border-[#252A3A] bg-[#121622] text-[#D6D1C6]'
                      }`}
                    >
                      {a.labelAr}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[#8E93A2] mb-1">المسار / الآلة المستهدفة</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {STEM_TARGETS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTargetStem(t.id)}
                      className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        targetStem === t.id
                          ? 'border-[#D4A853] bg-[#1B170F] text-[#F5DFAA]'
                          : 'border-[#252A3A] bg-[#121622] text-[#D6D1C6]'
                      }`}
                    >
                      {t.labelAr}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-[#C8C3B8] cursor-pointer">
              <input
                type="checkbox"
                checked={useStemWindow}
                onChange={(e) => setUseStemWindow(e.target.checked)}
                className="accent-[#D4A853] cursor-pointer"
              />
              <span>تطبيق تعديل المسار على مقطع زمني محدد فقط ({formatSec(startSec)} – {formatSec(endSec)})</span>
            </label>

            {useStemWindow && (
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, maxDur - 3)}
                  value={startSec}
                  onChange={(e) => setStartSec(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="البداية بالثواني"
                  className="w-full rounded-lg border border-[#262B3A] bg-[#0F121B] px-3 py-1.5 text-[#F5F2EB] font-mono tabular-nums"
                />
                <input
                  type="number"
                  min={startSec + 3}
                  max={maxDur}
                  value={endSec}
                  onChange={(e) => setEndSec(Math.min(maxDur, Number(e.target.value) || startSec + 5))}
                  placeholder="النهاية بالثواني"
                  className="w-full rounded-lg border border-[#262B3A] bg-[#0F121B] px-3 py-1.5 text-[#F5F2EB] font-mono tabular-nums"
                />
              </div>
            )}
          </div>
        )}

        {/* Section Lyrics Field (Mandatory for edit_lyrics_section, Optional for inpaint/extend) */}
        {operation !== 'stem_edit' && (
          <div>
            <label className="block text-[11px] text-[#8E93A2] mb-1">
              {operation === 'edit_lyrics_section'
                ? 'الكلمات العربية الجديدة للمقطع المحدد (مطلوبة):'
                : 'كلمات عربية إضافية لهذا المقطع (اختياري):'}
            </label>
            <textarea
              rows={3}
              value={updatedLyrics}
              onChange={(e) => setUpdatedLyrics(e.target.value)}
              placeholder={
                operation === 'edit_lyrics_section'
                  ? 'اكتب الأبيات العربية المعدّلة للمقطع المحدد مع التشكيل عند الحاجة...'
                  : 'أضف أبياتاً جديدة للتمديد أو الاستبدال، أو اتركه فارغاً للتعديل الموسيقي...'
              }
              className="w-full rounded-xl border border-[#262B3A] bg-[#0F121B] px-3 py-2 text-xs text-[#F5F2EB] leading-6 focus:outline-none focus:border-[#D4A853]"
            />
          </div>
        )}

        {/* Artistic Direction Note */}
        <div>
          <label className="block text-[11px] text-[#8E93A2] mb-1">
            توجيه إخراجي إضافي (اختياري):
          </label>
          <input
            type="text"
            value={instructionAr}
            onChange={(e) => setInstructionAr(e.target.value)}
            placeholder="مثلاً: ارفع حماس الزير والردّات الجماعية في هذا المقطع مع نقاء صوت المنشد"
            className="w-full rounded-xl border border-[#262B3A] bg-[#0F121B] px-3 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
          />
        </div>

        {/* Target Preview Slot Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-[#9B968C]">حفظ النسخة المعدّلة في خانة:</span>
          <div className="inline-flex gap-1.5">
            {([1, 2, 3] as PreviewSlotNumber[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTargetSlot(s)}
                className={`px-3 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  targetSlot === s
                    ? 'border-[#D4A853] bg-[#D4A853] text-[#0B0C10]'
                    : 'border-[#252A3A] bg-[#121622] text-[#C8C3B8]'
                }`}
              >
                معاينة {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {validationError && (
        <p className="text-xs text-amber-300 bg-amber-950/25 border border-amber-500/35 rounded-xl px-3.5 py-2">
          {validationError}
        </p>
      )}

      {/* Explicit Confirmation Box Before Dispatching Paid Multi-Turn Lyria 4 Call */}
      {confirmOpen ? (
        <div className="rounded-xl border border-[#D4A853]/60 bg-[#17140D] p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-[#F5DFAA]">
            <ShieldCheck className="w-4 h-4 text-[#D4A853]" />
            <span>تأكيد تنفيذ التعديل متعدد الأدوار على Google Lyria 4</span>
          </div>
          <p className="text-[#D8CDB5] leading-relaxed">
            سيُرسل هذا التعديل مرتبطاً بجلسة العمل الأصلية (<span className="font-mono">{activePreview.providerInteractionId?.slice(0, 16)}…</span>) ويُحفظ في المعاينة {targetSlot} دون المساس بالنسخة الأصلية. التكلفة المتوقعة: <strong className="text-[#F5DFAA]">$0.10</strong> لطلب واحد فقط بدون إعادة محاولة تلقائية.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleExecuteEdit}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#D4A853] hover:bg-[#E4BC6A] text-[#0B0C10] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>تنفيذ التعديل عبر Google Lyria 4 الآن</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="py-2.5 px-4 rounded-xl border border-[#353127] bg-[#12100B] font-semibold text-[#C8C0AE] cursor-pointer"
            >
              تراجع
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy || !hasLiveInteraction}
          onClick={handleOpenConfirm}
          className="w-full py-2.5 px-4 rounded-xl border border-[#D4A853]/55 bg-[#19150E] hover:bg-[#231D12] text-[#F5DFAA] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {hasLiveInteraction ? (
            <>
              <Sparkles className="w-4 h-4 text-[#D4A853]" />
              <span>تجهيز وتأكيد «{activeTabMeta.labelAr}» (Google Lyria 4)</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5 text-[#D4A853]" />
              <span>يتطلب تسجيلاً فعلياً من Google Lyria 4 لتفعيل التعديل متعدد الأدوار</span>
            </>
          )}
        </button>
      )}
    </div>
  );
};
