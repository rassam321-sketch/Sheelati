import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  PHASE_LABEL_MAP_AR,
  PRODUCTION_PHASE_STEPS,
  ProducerJobClient,
  ProductionPhaseStatus,
} from './producerTypes';

interface ProductionProgressCardProps {
  job: ProducerJobClient | null;
  livePhaseOverride?: ProductionPhaseStatus | null;
  isGenerating: boolean;
  elapsedSec: number;
  onRefreshJobStatus?: () => void;
  onManualRetry?: () => void;
}

const PHASE_ORDER: ProductionPhaseStatus[] = [
  'ready',
  'sending_request',
  'generating_music',
  'preparing_audio',
  'completed',
];

export const ProductionProgressCard: React.FC<ProductionProgressCardProps> = ({
  job,
  livePhaseOverride,
  isGenerating,
  elapsedSec,
  onRefreshJobStatus,
  onManualRetry,
}) => {
  const activePhase: ProductionPhaseStatus =
    livePhaseOverride || job?.phaseStatus || (isGenerating ? 'sending_request' : 'ready');

  const isFailed = activePhase === 'failed';
  const activeIndex = isFailed ? -1 : PHASE_ORDER.indexOf(activePhase);

  return (
    <div className="rounded-2xl border border-[#242938] bg-[#10141E] p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {isGenerating ? (
            <Loader2 className="w-5 h-5 text-[#D4A853] animate-spin shrink-0" />
          ) : isFailed ? (
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          ) : activePhase === 'completed' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-[#D4A853] shrink-0" />
          )}

          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-[#F5F2EB] truncate">
              حالة الإنتاج: {PHASE_LABEL_MAP_AR[activePhase]}
            </h3>
            <p className="text-[11px] text-[#8E93A2] tabular-nums">
              المحرك: {job?.modelId || 'lyria-4'}
              {job?.previewSlot ? ` · المعاينة ${job.previewSlot} من 3` : ''}
              {isGenerating && elapsedSec > 0 ? ` · ${elapsedSec} ث` : ''}
              {job ? ` · التكلفة الفعلية: $${job.actualCostUsd.toFixed(2)}` : ''}
            </p>
          </div>
        </div>

        {job && onRefreshJobStatus && !isGenerating && (
          <button
            type="button"
            onClick={onRefreshJobStatus}
            className="px-2.5 py-1.5 rounded-lg border border-[#282E3F] bg-[#141926] hover:border-[#D4A853]/60 text-[11px] font-semibold text-[#D6D1C6] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            title="استعادة أحدث حالة للعمل من الخادم دون إعادة إرسال طلب جديد"
          >
            <RefreshCw className="w-3 h-3 text-[#D4A853]" />
            <span>تحديث الحالة</span>
          </button>
        )}
      </div>

      {/* Explicit 5-step progress rail + failure state */}
      <ol className="grid grid-cols-1 sm:grid-cols-5 gap-2" aria-label="مراحل تنفيذ الإنتاج">
        {PRODUCTION_PHASE_STEPS.map((step, idx) => {
          const isReached = !isFailed && activeIndex >= idx;
          const isCurrent = !isFailed && activeIndex === idx;
          return (
            <li
              key={step.id}
              className={`rounded-xl border px-2.5 py-2 transition-colors ${
                isCurrent
                  ? 'border-[#D4A853]/70 bg-[#1B1710] text-[#F5E6C4]'
                  : isReached
                  ? 'border-emerald-500/30 bg-[#0E1814] text-emerald-200'
                  : 'border-[#1E2332] bg-[#0B0E16] text-[#7D8291]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <span className="tabular-nums opacity-70">{idx + 1}.</span>
                <span className="leading-snug">{step.labelAr}</span>
              </div>
            </li>
          );
        })}
      </ol>

      {job?.statusMessageAr && (
        <p
          className={`text-xs leading-relaxed rounded-xl border p-3.5 ${
            isFailed
              ? 'border-red-500/35 bg-red-950/25 text-red-200'
              : job.isMockTest
              ? 'border-amber-500/35 bg-amber-950/20 text-amber-100'
              : 'border-[#1E2332] bg-[#0B0D14] text-[#D6D1C6]'
          }`}
        >
          {job.statusMessageAr}
        </p>
      )}

      {isFailed && job?.canManualRetry && onManualRetry && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onManualRetry}
            className="px-4 py-2 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>إعادة المحاولة يدوياً</span>
          </button>
        </div>
      )}
    </div>
  );
};
