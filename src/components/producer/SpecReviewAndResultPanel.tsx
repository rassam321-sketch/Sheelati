import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  FlaskConical,
  Loader2,
  Lock,
  Music2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ComposedPrompt13Client,
  InstrumentalReferenceAudioClient,
  Lyria4StudioEditPayloadClient,
  LyriaCapabilitiesClient,
  PreparedRevisionPlanClient,
  PreviewSlotNumber,
  ProducerCatalogClient,
  ProducerJobClient,
  ProducerPreviewClient,
  ProducerSpecClient,
  ProductionPhaseStatus,
  RevisionActionId,
} from './producerTypes';
import { ProductionProgressCard } from './ProductionProgressCard';
import { PronunciationAndTashkeelCard } from './PronunciationAndTashkeelCard';
import { ShaylaPreviewScreen } from './ShaylaPreviewScreen';

interface SpecReviewAndResultPanelProps {
  spec: ProducerSpecClient;
  catalog: ProducerCatalogClient | null;
  capabilities: LyriaCapabilitiesClient | null;
  composedPrompt: ComposedPrompt13Client | null;
  latestJob: ProducerJobClient | null;
  previews: ProducerPreviewClient[];
  activePreviewId: string | null;
  pendingRevisionPlan: PreparedRevisionPlanClient | null;
  lastRevisionNoticeAr: string | null;
  livePhaseOverride: ProductionPhaseStatus | null;
  isGenerating: boolean;
  elapsedSec: number;
  mockTestMode: boolean;
  readyForReview: boolean;
  isSignedIn: boolean;
  busy: boolean;
  mobileViewMode?: 'all' | 'spec_only' | 'preview_only';
  onJumpToSpecStep?: () => void;
  instrumentalReference: InstrumentalReferenceAudioClient | null;
  onSetInstrumentalReference: (ref: InstrumentalReferenceAudioClient | null) => void;
  onToggleMockTestMode: (enabled: boolean) => void;
  onUpdateSpecField: (patch: Partial<ProducerSpecClient>) => void;
  onApproveAndGenerate: (slotNumber?: PreviewSlotNumber, simulateFailure?: boolean) => Promise<void>;
  onRefreshJobStatus: () => Promise<void>;
  onSelectPreviewSlot: (preview: ProducerPreviewClient) => void;
  onRatePreview: (previewId: string, rating: number) => Promise<void>;
  onPrepareRevision: (
    actionId: RevisionActionId,
    customNoteAr?: string,
    targetMusicalStyle?: string
  ) => Promise<void>;
  onConfirmPreparedRevision: (targetSlot: PreviewSlotNumber) => Promise<void>;
  onCancelPreparedRevision: () => void;
  onRunLyria4Edit: (payload: Lyria4StudioEditPayloadClient) => Promise<void>;
  onRequireSignIn: () => void;
}

export const SpecReviewAndResultPanel: React.FC<SpecReviewAndResultPanelProps> = ({
  spec,
  catalog,
  capabilities,
  composedPrompt,
  latestJob,
  previews,
  activePreviewId,
  pendingRevisionPlan,
  lastRevisionNoticeAr,
  livePhaseOverride,
  isGenerating,
  elapsedSec,
  mockTestMode,
  readyForReview,
  isSignedIn,
  busy,
  mobileViewMode = 'all',
  onJumpToSpecStep,
  instrumentalReference,
  onSetInstrumentalReference,
  onToggleMockTestMode,
  onUpdateSpecField,
  onApproveAndGenerate,
  onRefreshJobStatus,
  onSelectPreviewSlot,
  onRatePreview,
  onPrepareRevision,
  onConfirmPreparedRevision,
  onCancelPreparedRevision,
  onRunLyria4Edit,
  onRequireSignIn,
}) => {
  const [editingPrefs, setEditingPrefs] = useState(false);
  const [showTechnicalPrompt, setShowTechnicalPrompt] = useState(false);
  const [showRefAudioBox, setShowRefAudioBox] = useState(false);
  const [refAudioError, setRefAudioError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [excludedInput, setExcludedInput] = useState('');
  const [pendingConfirmSlot, setPendingConfirmSlot] = useState<PreviewSlotNumber | 'default' | null>(
    null
  );
  const refFileInputRef = useRef<HTMLInputElement | null>(null);

  const labelOf = (list: Array<{ id: string; labelAr: string }> | undefined, id?: string) =>
    list?.find((x) => x.id === id)?.labelAr || id || 'لم يُحدد بعد';

  const handleCopyPrompt = async () => {
    if (!composedPrompt?.fullPromptEn) return;
    try {
      await navigator.clipboard.writeText(composedPrompt.fullPromptEn);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePickReferenceAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRefAudioError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    let mimeType: 'audio/mpeg' | 'audio/wav' | null = null;
    if (
      file.type === 'audio/mpeg' ||
      file.type === 'audio/mp3' ||
      lowerName.endsWith('.mp3')
    ) {
      mimeType = 'audio/mpeg';
    } else if (
      file.type === 'audio/wav' ||
      file.type === 'audio/x-wav' ||
      file.type === 'audio/wave' ||
      lowerName.endsWith('.wav')
    ) {
      mimeType = 'audio/wav';
    }

    if (!mimeType) {
      setRefAudioError('يرجى اختيار ملف صوتي بصيغة MP3 أو WAV فقط.');
      return;
    }
    if (file.size < 4 * 1024 || file.size > 10 * 1024 * 1024) {
      setRefAudioError('حجم المرجع الصوتي الآلي يجب أن يكون بين 4 كيلوبايت و 10 ميجابايت.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      if (!base64) {
        setRefAudioError('تعذر قراءة الملف الصوتي المرجعي.');
        return;
      }
      onSetInstrumentalReference({
        fileName: file.name,
        mimeType,
        byteSize: file.size,
        base64,
        referenceMode: instrumentalReference?.referenceMode || 'style_reference',
        confirmedInstrumentalOnly: false,
      });
      setShowRefAudioBox(true);
    };
    reader.onerror = () => setRefAudioError('تعذر قراءة الملف الصوتي المرجعي.');
    reader.readAsDataURL(file);
  };

  const referenceNeedsConfirmation = Boolean(
    instrumentalReference && !instrumentalReference.confirmedInstrumentalOnly
  );
  const canApprove = Boolean(
    spec.workType && spec.approvedLyrics.trim().length >= 8 && !referenceNeedsConfirmation
  );
  const isOneTimeArmed = Boolean(
    capabilities?.oneTimeTest?.armed && capabilities.oneTimeTest.remainingCalls > 0
  );
  const requiresPaidConfirmation = Boolean(
    !mockTestMode && (isOneTimeArmed || capabilities?.paidGateEnabled)
  );
  const approvedLinesCount = spec.approvedLyrics.split('\n').filter((l) => l.trim().length > 0).length;
  const activePronRulesCount = spec.pronunciationRules?.length || 0;

  const requestProductionWithGuard = (slotNumber?: PreviewSlotNumber) => {
    if (referenceNeedsConfirmation) {
      setShowRefAudioBox(true);
      setRefAudioError(
        'يجب تأكيد أن الملف المرجعي آلي بالكامل (بدون غناء أو كلام بشري) قبل الإرسال إلى Google Lyria 4.'
      );
      return;
    }
    if (requiresPaidConfirmation) {
      setPendingConfirmSlot(slotNumber ?? 'default');
      return;
    }
    void onApproveAndGenerate(slotNumber);
  };

  const primaryCtaLabel =
    spec.workType === 'zaffa'
      ? 'ابدأ إنتاج الزفة'
      : spec.workType === 'song' || spec.workType === 'song_romantic'
      ? 'ابدأ إنتاج الأغنية'
      : 'ابدأ إنتاج الشيلة';

  const showSpecSection = mobileViewMode !== 'preview_only';
  const showPreviewSection = mobileViewMode !== 'spec_only';

  return (
    <div className="space-y-4">
      {/* 1. Live Specification & Order Review Card */}
      {showSpecSection && (
      <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-[#F5F2EB]">
              {readyForReview ? 'مراجعة مواصفات العمل قبل الإنتاج' : 'ملخص المواصفات الحي'}
            </h2>
            <p className="text-[11px] text-[#8E93A2]">
              يُبنى تلقائياً من حوارك دون إعادة إدخال البيانات، ويمكنك تعديل أي بند مباشرة
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingPrefs((v) => !v)}
            className="px-3 py-1.5 rounded-lg border border-[#282D3B] bg-[#151924] hover:border-[#D4A853]/60 text-xs font-semibold text-[#E2DDD2] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#D4A853]" />
            <span>{editingPrefs ? 'إغلاق التعديل' : 'تعديل التفضيلات'}</span>
          </button>
        </div>

        {/* Clean Key-Value Spec Summary */}
        {!editingPrefs ? (
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#131722] border border-[#1E2332] p-3">
              <dt className="text-[#8E93A2] mb-1">نوع العمل</dt>
              <dd className="font-bold text-[#F5F2EB]">{labelOf(catalog?.workTypes, spec.workType)}</dd>
            </div>
            <div className="rounded-xl bg-[#131722] border border-[#1E2332] p-3">
              <dt className="text-[#8E93A2] mb-1">اللون الموسيقي</dt>
              <dd className="font-bold text-[#F5F2EB]">{labelOf(catalog?.musicalStyles, spec.musicalStyle)}</dd>
            </div>
            <div className="rounded-xl bg-[#131722] border border-[#1E2332] p-3">
              <dt className="text-[#8E93A2] mb-1">الإيقاع والطاقة</dt>
              <dd className="font-bold text-[#F5F2EB]">
                {labelOf(catalog?.rhythmEnergies, spec.rhythmEnergy)}
                {spec.bpmTarget ? ` (${spec.bpmTarget} BPM)` : ''}
              </dd>
            </div>
            <div className="rounded-xl bg-[#131722] border border-[#1E2332] p-3">
              <dt className="text-[#8E93A2] mb-1">طبيعة الصوت والأداء</dt>
              <dd className="font-bold text-[#F5F2EB]">
                {labelOf(catalog?.vocalCharacters, spec.vocalCharacter)}
                {spec.vocalDelivery ? ` · ${labelOf(catalog?.vocalDeliveries, spec.vocalDelivery)}` : ''}
              </dd>
            </div>
            <div className="col-span-2 rounded-xl bg-[#131722] border border-[#1E2332] p-3 space-y-1">
              <dt className="text-[#8E93A2]">التوزيع والآلات</dt>
              <dd className="font-bold text-[#F5F2EB]">{labelOf(catalog?.arrangements, spec.arrangement)}</dd>
              {spec.excludedInstruments.length > 0 && (
                <p className="text-[11px] text-amber-300/90 pt-0.5">
                  آلات مستبعدة صراحةً: {spec.excludedInstruments.join('، ')}
                </p>
              )}
            </div>
            <div className="rounded-xl bg-[#131722] border border-[#1E2332] p-3">
              <dt className="text-[#8E93A2] mb-1">المدة المستهدفة</dt>
              <dd className="font-bold text-[#F5F2EB] tabular-nums">{spec.durationSec} ثانية</dd>
            </div>
            <div className="rounded-xl bg-[#131722] border border-[#1E2332] p-3">
              <dt className="text-[#8E93A2] mb-1">الكلمات المعتمدة</dt>
              <dd className="font-bold text-[#F5F2EB]">
                {spec.lyricsStatus === 'approved' ? (
                  <span className="text-emerald-400">
                    معتمدة ({spec.approvedLyrics.split('\n').filter(Boolean).length} سطر)
                  </span>
                ) : spec.lyricsStatus === 'draft_awaiting_approval' ? (
                  <span className="text-[#D4A853]">بانتظار اعتمادك</span>
                ) : (
                  <span className="text-[#8E93A2]">لم تُضف بعد</span>
                )}
              </dd>
            </div>
          </dl>
        ) : (
          /* Quick Inline Preference Editor */
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[#9B968C] mb-1">عنوان العمل</label>
              <input
                type="text"
                value={spec.title}
                onChange={(e) => onUpdateSpecField({ title: e.target.value })}
                className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-[#F5F2EB]"
                placeholder="عنوان الشيلة أو الأغنية أو الزفة"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[#9B968C] mb-1">نوع العمل</label>
                <select
                  value={spec.workType || ''}
                  onChange={(e) => onUpdateSpecField({ workType: e.target.value || undefined })}
                  className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-[#F5F2EB]"
                >
                  <option value="">اختر نوع العمل</option>
                  {catalog?.workTypes.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.labelAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#9B968C] mb-1">اللون الموسيقي</label>
                <select
                  value={spec.musicalStyle || ''}
                  onChange={(e) => onUpdateSpecField({ musicalStyle: e.target.value || undefined })}
                  className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-[#F5F2EB]"
                >
                  <option value="">اختر اللون</option>
                  {catalog?.musicalStyles.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.labelAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#9B968C] mb-1">الإيقاع والطاقة</label>
                <select
                  value={spec.rhythmEnergy || ''}
                  onChange={(e) => onUpdateSpecField({ rhythmEnergy: e.target.value || undefined })}
                  className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-[#F5F2EB]"
                >
                  <option value="">اختر الإيقاع</option>
                  {catalog?.rhythmEnergies.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.labelAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#9B968C] mb-1">التوزيع والآلات</label>
                <select
                  value={spec.arrangement || ''}
                  onChange={(e) => onUpdateSpecField({ arrangement: e.target.value || undefined })}
                  className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-[#F5F2EB]"
                >
                  <option value="">اختر التوزيع</option>
                  {catalog?.arrangements.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.labelAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#9B968C] mb-1">طبيعة الصوت</label>
                <select
                  value={spec.vocalCharacter || ''}
                  onChange={(e) => onUpdateSpecField({ vocalCharacter: e.target.value || undefined })}
                  className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-[#F5F2EB]"
                >
                  <option value="">اختر الصوت</option>
                  {catalog?.vocalCharacters.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.labelAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#9B968C] mb-1">أسلوب الأداء</label>
                <select
                  value={spec.vocalDelivery || ''}
                  onChange={(e) => onUpdateSpecField({ vocalDelivery: e.target.value || undefined })}
                  className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-[#F5F2EB]"
                >
                  <option value="">اختر الأداء</option>
                  {catalog?.vocalDeliveries.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.labelAr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[#9B968C] mb-1">
                  المدة المستهدفة ({spec.durationSec} ثانية)
                </label>
                <input
                  type="range"
                  min={45}
                  max={300}
                  step={15}
                  value={spec.durationSec}
                  onChange={(e) => onUpdateSpecField({ durationSec: Number(e.target.value) })}
                  className="w-full accent-[#D4A853]"
                />
              </div>
              <div>
                <label className="block text-[#9B968C] mb-1">صيغة الإخراج</label>
                <select
                  value={spec.preferredFormat}
                  onChange={(e) =>
                    onUpdateSpecField({ preferredFormat: e.target.value === 'wav' ? 'wav' : 'mp3' })
                  }
                  className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-[#F5F2EB]"
                >
                  <option value="mp3">MP3 ستوديو</option>
                  <option value="wav">WAV غير مضغوط (Lyria 4)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[#9B968C] mb-1">منع آلات محددة (تعليمات سلبية)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={excludedInput}
                  onChange={(e) => setExcludedInput(e.target.value)}
                  placeholder="مثلاً: العود، الكيبورد، الجيتار"
                  className="flex-1 rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2 text-[#F5F2EB]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = excludedInput.trim();
                    if (!clean) return;
                    onUpdateSpecField({
                      excludedInstruments: Array.from(new Set([...spec.excludedInstruments, clean])),
                    });
                    setExcludedInput('');
                  }}
                  className="px-3 py-2 rounded-xl bg-[#1C2130] border border-[#2C3245] text-[#D4A853] font-bold cursor-pointer"
                >
                  إضافة
                </button>
              </div>
              {spec.excludedInstruments.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {spec.excludedInstruments.map((inst) => (
                    <button
                      key={inst}
                      type="button"
                      onClick={() =>
                        onUpdateSpecField({
                          excludedInstruments: spec.excludedInstruments.filter((x) => x !== inst),
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#1D1614] border border-amber-500/30 text-[11px] text-amber-200 cursor-pointer"
                    >
                      {inst} ×
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Dev-only Zero-Cost Mock Test Toggle (ONLY visible when paid Lyria gate is OFF in dev) */}
        {capabilities?.mockTestModeAllowed && !capabilities.paidGateEnabled && (
          <div className="rounded-xl border border-[#262C3D] bg-[#0B0E16] p-3 space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={mockTestMode}
                onChange={(e) => onToggleMockTestMode(e.target.checked)}
                className="mt-0.5 accent-[#D4A853] cursor-pointer"
              />
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-[#E5DFD2] inline-flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-[#D4A853]" />
                  <span>وضع اختبار الواجهات وحالات النظام Mock UI ($0 — بدون صوت تجريبي)</span>
                </div>
                <p className="text-[11px] text-[#8E93A2] leading-relaxed">
                  مخصص لاختبار الواجهات، انتقال الحالات، التقييم ونسخ البرومبت فقط دون تفعيل Lyria 4 المدفوع. لا يُشغّل أي نغمة اصطناعية ولا يعرض حالة مكتمل لملف غير منتَج ولا يُحتسب ضمن المعاينات الحقيقية الثلاث.
                </p>
              </div>
            </label>

            {mockTestMode && isSignedIn && canApprove && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E2332]">
                <span className="text-[10px] text-[#8E93A2]">
                  اختبار انتقال الحالات (Pending → Processing → Failed) بتكلفة $0:
                </span>
                <button
                  type="button"
                  disabled={busy || isGenerating}
                  onClick={() => onApproveAndGenerate(undefined, true)}
                  className="px-2.5 py-1.5 rounded-lg border border-red-500/35 bg-red-950/25 hover:bg-red-950/45 text-[11px] font-bold text-red-200 cursor-pointer disabled:opacity-45"
                >
                  محاكاة فشل Mock ($0)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Authorized One-Time Real Lyria 4 Production Banner */}
        {capabilities?.oneTimeTest?.armed && capabilities.oneTimeTest.remainingCalls > 0 && (
          <div className="rounded-xl border border-[#D4A853]/60 bg-[#1B170D] p-3.5 space-y-1 text-xs">
            <p className="font-extrabold text-[#F2D186]">
              وضع الإنتاج الحقيقي المعتمد لمرة واحدة جاهز — Google {capabilities.oneTimeTest.targetModel} (
              {capabilities.oneTimeTest.remainingCalls}/{capabilities.oneTimeTest.maxCalls} متبقٍ)
            </p>
            <p className="text-[11px] text-[#D8CDB5] leading-relaxed">
              التكلفة المتوقعة: $0.10 لطلب واحد فقط · ممنوع إعادة المحاولة التلقائية أو التبديل إلى نموذج آخر · سيُقفل الحارس تلقائياً فور إرسال هذا الطلب.
            </p>
          </div>
        )}

        {/* Primary Approval & Start Production CTA */}
        <div className="pt-1 space-y-2.5">
          {isSignedIn ? (
            <button
              type="button"
              disabled={busy || isGenerating || !canApprove}
              onClick={() => requestProductionWithGuard()}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#E2B45A] to-[#D4973E] hover:from-[#ECC574] hover:to-[#E0A750] text-[#0B0C10] font-extrabold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 shadow-lg shadow-[#D4A853]/15"
            >
              {busy || isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {isGenerating
                  ? 'جارٍ تنفيذ الإنتاج...'
                  : isOneTimeArmed
                  ? `${primaryCtaLabel} (تنفيذ Lyria 4 المعتمد — مرة واحدة)`
                  : primaryCtaLabel}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequireSignIn}
              className="w-full py-3 px-4 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>سجّل دخولك لحفظ الطلب وبدء الإنتاج</span>
            </button>
          )}

          {!canApprove && (
            <p className="text-[11px] text-[#8E93A2] text-center">
              {referenceNeedsConfirmation
                ? 'يرجى تأكيد أن المرجع الصوتي المرفق آلي بالكامل (بدون غناء) أو إزالته للمتابعة.'
                : 'أكمل تحديد نوع العمل واعتماد الكلمات لتفعيل زر بدء الإنتاج.'}
            </p>
          )}
        </div>
      </div>
      )}

      {/* 1b. Optional Google Lyria 4 Purely-Instrumental Reference Audio Uploader */}
      {showSpecSection && (
      <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] px-4 sm:px-5 py-3.5 space-y-3">
        <button
          type="button"
          onClick={() => setShowRefAudioBox((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-xs font-extrabold text-[#F5F2EB] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Music2 className="w-4 h-4 text-[#D4A853]" />
            <span>مرجع صوتي آلي اختياري (حصري لـ Google Lyria 4)</span>
            {instrumentalReference && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#1F1A10] border border-[#D4A853]/45 text-[#F2D186]">
                مرفق
              </span>
            )}
          </span>
          {showRefAudioBox ? (
            <ChevronUp className="w-4 h-4 text-[#9B968C]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#9B968C]" />
          )}
        </button>

        {showRefAudioBox && (
          <div className="space-y-3 pt-1 border-t border-[#1C2130] text-xs">
            <p className="text-[11px] text-[#9B968C] leading-relaxed">
              ارفع مقطعاً <strong className="text-[#E5DFD2]">آلياً بالكامل (إيقاع/عود/توزيع بدون غناء)</strong> بصيغة MP3 أو WAV حتى 10MB ليستلهم Google Lyria 4 أسلوبه أو يبني الغناء مباشرة فوق خطه الزمني.
            </p>

            <input
              ref={refFileInputRef}
              type="file"
              accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,.mp3,.wav"
              onChange={handlePickReferenceAudio}
              className="hidden"
            />

            {!instrumentalReference ? (
              <button
                type="button"
                onClick={() => refFileInputRef.current?.click()}
                className="w-full py-3 px-4 rounded-xl border border-dashed border-[#2F364B] bg-[#0B0D14] hover:border-[#D4A853]/70 text-xs font-bold text-[#E5DFD2] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4 text-[#D4A853]" />
                <span>اختيار ملف مرجعي آلي (MP3 أو WAV — حتى 10MB)</span>
              </button>
            ) : (
              <div className="rounded-xl border border-[#262C3D] bg-[#0B0D14] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-[#F5F2EB] truncate">{instrumentalReference.fileName}</p>
                    <p className="text-[11px] text-[#8E93A2] font-mono tabular-nums">
                      {instrumentalReference.mimeType === 'audio/wav' ? 'WAV' : 'MP3'} ·{' '}
                      {(instrumentalReference.byteSize / (1024 * 1024)).toFixed(2)} MB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSetInstrumentalReference(null);
                      setRefAudioError(null);
                    }}
                    className="p-2 rounded-lg border border-red-500/30 bg-red-950/20 text-red-300 hover:bg-red-950/40 cursor-pointer"
                    aria-label="إزالة المرجع الصوتي"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Reference Mode Toggle */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSetInstrumentalReference({
                        ...instrumentalReference,
                        referenceMode: 'style_reference',
                      })
                    }
                    className={`rounded-lg border px-2.5 py-2 text-start cursor-pointer ${
                      instrumentalReference.referenceMode === 'style_reference'
                        ? 'border-[#D4A853] bg-[#1B170F] text-[#F5DFAA]'
                        : 'border-[#242938] bg-[#121622] text-[#C8C3B8]'
                    }`}
                  >
                    <div className="font-bold text-[11px]">استلهام الأسلوب والإيقاع</div>
                    <div className="text-[10px] text-[#9B968C]">Style Reference</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSetInstrumentalReference({
                        ...instrumentalReference,
                        referenceMode: 'timeline_locked',
                      })
                    }
                    className={`rounded-lg border px-2.5 py-2 text-start cursor-pointer ${
                      instrumentalReference.referenceMode === 'timeline_locked'
                        ? 'border-[#D4A853] bg-[#1B170F] text-[#F5DFAA]'
                        : 'border-[#242938] bg-[#121622] text-[#C8C3B8]'
                    }`}
                  >
                    <div className="font-bold text-[11px]">الالتزام بالخط الزمني</div>
                    <div className="text-[10px] text-[#9B968C]">Timeline-Locked</div>
                  </button>
                </div>

                {/* Mandatory Purely-Instrumental Policy Checkbox */}
                <label className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-950/15 p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={instrumentalReference.confirmedInstrumentalOnly}
                    onChange={(e) => {
                      setRefAudioError(null);
                      onSetInstrumentalReference({
                        ...instrumentalReference,
                        confirmedInstrumentalOnly: e.target.checked,
                      });
                    }}
                    className="mt-0.5 accent-[#D4A853] cursor-pointer"
                  />
                  <span className="text-[11px] text-amber-100 leading-relaxed">
                    أؤكد أن هذا الملف <strong>آلي بالكامل وخالٍ تماماً من أي غناء أو صوت بشري</strong> (سياسة Google Lyria 4 ترفض أي مرجع يحتوي على صوت بشري).
                  </span>
                </label>
              </div>
            )}

            {refAudioError && (
              <p className="text-[11px] text-amber-300 bg-amber-950/25 border border-amber-500/35 rounded-lg px-3 py-2">
                {refAudioError}
              </p>
            )}
          </div>
        )}
      </div>
      )}

      {/* 1c. Pre-Generation Pronunciation Editor & Auto-Tashkeel Readiness Checker */}
      {showSpecSection && (
        <PronunciationAndTashkeelCard spec={spec} onUpdateSpecField={onUpdateSpecField} />
      )}

      {/* 2. Live 6-Stage Production Status Card */}
      {showPreviewSection && (latestJob || isGenerating) && (
        <ProductionProgressCard
          job={latestJob}
          livePhaseOverride={livePhaseOverride}
          isGenerating={isGenerating}
          elapsedSec={elapsedSec}
          onRefreshJobStatus={onRefreshJobStatus}
          onManualRetry={() => requestProductionWithGuard(latestJob?.previewSlot)}
        />
      )}

      {/* 3. Dedicated Shayla Preview, 3-Preview Switcher, Custom Audio Player, Rating & Revisions */}
      {showPreviewSection && previews.length > 0 && (
        <ShaylaPreviewScreen
          spec={spec}
          catalog={catalog}
          capabilities={capabilities}
          previews={previews}
          activePreviewId={activePreviewId}
          pendingRevisionPlan={pendingRevisionPlan}
          lastRevisionNoticeAr={lastRevisionNoticeAr}
          busy={busy || isGenerating}
          onSelectPreviewSlot={onSelectPreviewSlot}
          onGenerateForSlot={(slot) => {
            requestProductionWithGuard(slot);
            return Promise.resolve();
          }}
          onRatePreview={onRatePreview}
          onPrepareRevision={onPrepareRevision}
          onConfirmPreparedRevision={onConfirmPreparedRevision}
          onCancelPreparedRevision={onCancelPreparedRevision}
          onRunLyria4Edit={onRunLyria4Edit}
        />
      )}

      {/* Clean Empty State when user opens Step 3 (Preview) on mobile before starting production */}
      {mobileViewMode === 'preview_only' && previews.length === 0 && !latestJob && !isGenerating && (
        <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#18150E] border border-[#D4A853]/35 mx-auto flex items-center justify-center">
            <Music2 className="w-6 h-6 text-[#D4A853]" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-[#F5F2EB]">
              لا توجد معاينات بعد لهذا العمل
            </h3>
            <p className="text-xs text-[#9B968C] leading-relaxed">
              راجع مواصفات الشيلة والنطق في الخطوة السابقة ثم اضغط بدء الإنتاج لتظهر هنا شاشة المعاينة، وفيديو الريلز 9:16، وأدوات استوديو Google Lyria 4.
            </p>
          </div>
          {onJumpToSpecStep && (
            <button
              type="button"
              onClick={onJumpToSpecStep}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4A853] hover:bg-[#E4BC6A] text-[#0B0C10] text-xs font-extrabold cursor-pointer"
            >
              الانتقال إلى المواصفات وبدء الإنتاج
            </button>
          )}
        </div>
      )}

      {/* Pre-Generation Final Confirmation Modal (Triggered Strictly Before Any Paid / One-Time Test Lyria 4 Call) */}
      {pendingConfirmSlot !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lyria-final-confirm-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#D4A853]/60 bg-[#0F121B] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#D4A853] shrink-0" />
                <h3 id="lyria-final-confirm-title" className="text-base font-extrabold text-[#F5F2EB]">
                  التأكيد النهائي قبل إرسال الطلب إلى Google Lyria 4
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirmSlot(null)}
                aria-label="إغلاق نافذة التأكيد"
                className="p-1 rounded-lg text-[#8E93A2] hover:text-[#F5F2EB] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-[#232838] bg-[#0B0D14] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8E93A2]">عنوان العمل:</span>
                <span className="font-bold text-[#F5F2EB]">{spec.title || 'عمل موسيقي جديد'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8E93A2]">النموذج المستهدف:</span>
                <span className="font-mono font-bold text-[#D4A853]">
                  Google {capabilities?.oneTimeTest?.targetModel || capabilities?.activeModel || 'lyria-4'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8E93A2]">الكلمات المعتمدة (حرفياً):</span>
                <span className="font-bold text-emerald-300 tabular-nums">
                  {approvedLinesCount} سطر · محفوظة دون تعديل
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8E93A2]">قواعد النطق المخصصة:</span>
                <span className="font-bold text-[#F5F2EB] tabular-nums">
                  {activePronRulesCount > 0 ? `${activePronRulesCount} قواعد مفعّلة` : 'تلقائي حسب اللهجة'}
                </span>
              </div>
              {instrumentalReference && instrumentalReference.confirmedInstrumentalOnly && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#8E93A2]">المرجع الصوتي الآلي:</span>
                  <span className="font-bold text-emerald-300 truncate max-w-[220px]">
                    {instrumentalReference.fileName} (
                    {instrumentalReference.referenceMode === 'timeline_locked'
                      ? 'خط زمني'
                      : 'أسلوب'}
                    )
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1D2231]">
                <span className="text-[#8E93A2]">التكلفة المتوقعة وحارس التشغيل:</span>
                <span className="font-extrabold text-[#F2D186] tabular-nums">
                  $0.10 ·{' '}
                  {isOneTimeArmed
                    ? `استدعاء واحد (${capabilities?.oneTimeTest?.remainingCalls}/${capabilities?.oneTimeTest?.maxCalls}) ويُقفل الحارس تلقائياً`
                    : 'طلب واحد بلا إعادة محاولة تلقائية'}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-[#C8C3B8] leading-relaxed">
              لن يقوم النظام بأي إعادة محاولة مدفوعة تلقائية أو تبديل إلى نموذج آخر في حال فشل الطلب. سيتم حفظ الملف الصوتي الغنائي الحقيقي الناتج مباشرة في مكتبتك ومعاينته داخل التطبيق.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy || isGenerating}
                onClick={async () => {
                  const slotToRun = pendingConfirmSlot === 'default' ? undefined : pendingConfirmSlot;
                  setPendingConfirmSlot(null);
                  await onApproveAndGenerate(slotToRun);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#E2B45A] to-[#D4973E] hover:from-[#ECC574] hover:to-[#E0A750] text-[#0B0C10] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Sparkles className="w-4 h-4" />
                <span>تأكيد وإرسال طلب Google Lyria 4 الآن</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingConfirmSlot(null)}
                className="py-2.5 px-4 rounded-xl border border-[#2C3245] bg-[#151924] text-xs font-bold text-[#C8C3B8] hover:text-[#F5F2EB] cursor-pointer"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Optional Hidden-by-Default Technical 13-Part Prompt Inspector */}
      {showPreviewSection && composedPrompt && (
        <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] px-5 py-3.5">
          <button
            type="button"
            onClick={() => setShowTechnicalPrompt((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-semibold text-[#9B968C] hover:text-[#D4A853] cursor-pointer"
          >
            <span>
              عرض التفاصيل التقنية للبرومبت عند الطلب (النسخة v{composedPrompt.versionNumber} · ١٣ بنداً)
            </span>
            {showTechnicalPrompt ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {showTechnicalPrompt && (
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#8E93A2]">
                  {composedPrompt.reasonAr} · حفظ الكلمات حرفياً:{' '}
                  {composedPrompt.lyricsPreservedVerbatim ? 'نعم' : 'لا'}
                </span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="px-2.5 py-1 rounded-lg border border-[#2C3142] bg-[#161A25] text-[11px] font-semibold text-[#F5F2EB] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3 text-[#D4A853]" />
                  <span>{copiedPrompt ? 'تم النسخ' : 'نسخ البرومبت'}</span>
                </button>
              </div>
              <pre
                dir="ltr"
                className="p-3.5 rounded-xl bg-[#080A0F] border border-[#1E2332] text-[11px] text-[#C8C3B8] overflow-x-auto max-h-72 overflow-y-auto whitespace-pre-wrap font-mono leading-relaxed"
              >
                {composedPrompt.fullPromptEn}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
