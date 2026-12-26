import React, { useState } from 'react';
import {
  Bookmark,
  Clock,
  Copy,
  FolderOpen,
  History,
  Loader2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  SavedMusicRequestRecord,
  SavedPromptVersionRecord,
  UserMusicPreferenceRecord,
} from '../../types/sheelati';

interface MyWorksLibraryPanelProps {
  isSignedIn: boolean;
  loading: boolean;
  requests: SavedMusicRequestRecord[];
  activeRequestId: string | null;
  promptVersions: SavedPromptVersionRecord[];
  userPreferences: UserMusicPreferenceRecord | null;
  onSelectRequest: (req: SavedMusicRequestRecord) => Promise<void>;
  onDeleteRequest: (requestId: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onRequireSignIn: () => void;
}

const STATUS_LABELS_AR: Record<string, string> = {
  drafting: 'قيد المحادثة',
  review_ready: 'جاهز للاعتماد',
  awaiting_lyria_activation: 'جاهز لـ Lyria (بانتظار التفعيل)',
  processing: 'قيد التوليد',
  completed: 'مكتمل',
  failed: 'تعذر التوليد',
};

export const MyWorksLibraryPanel: React.FC<MyWorksLibraryPanelProps> = ({
  isSignedIn,
  loading,
  requests,
  activeRequestId,
  promptVersions,
  userPreferences,
  onSelectRequest,
  onDeleteRequest,
  onRefresh,
  onRequireSignIn,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!isSignedIn) {
    return (
      <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] p-6 text-center space-y-3">
        <FolderOpen className="w-8 h-8 text-[#D4A853] mx-auto" />
        <h3 className="text-sm font-bold text-[#F5F2EB]">مكتبة أعمالي وطلباتي</h3>
        <p className="text-xs text-[#9B968C] leading-relaxed">
          سجّل دخولك لحفظ طلباتك الموسيقية، ذاكرة ذوقك المفضّل، ونسخ البرومبت الاحترافية للرجوع إليها في أي وقت.
        </p>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="px-4 py-2 rounded-xl bg-[#D4A853] text-[#0B0C10] text-xs font-extrabold cursor-pointer"
        >
          تسجيل الدخول
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Saved Taste Memory */}
      {userPreferences && (
        <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#D4A853]">
            <Bookmark className="w-3.5 h-3.5" />
            <span>ذاكرة ذوقك الموسيقي المحفوظة</span>
          </div>
          <div className="text-[11px] text-[#C8C3B8] space-y-1">
            {userPreferences.defaultDialect && (
              <p>اللهجة المفضلة: <span className="text-[#F5F2EB] font-semibold">{userPreferences.defaultDialect}</span></p>
            )}
            {userPreferences.excludedInstruments && userPreferences.excludedInstruments.length > 0 && (
              <p>
                آلات تستبعدها عادةً:{' '}
                <span className="text-amber-300">{userPreferences.excludedInstruments.join('، ')}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Saved Music Requests List */}
      <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F5F2EB]">
            <FolderOpen className="w-4 h-4 text-[#D4A853]" />
            <span>أعمالي وطلباتي ({requests.length})</span>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="text-xs text-[#9B968C] hover:text-[#D4A853] inline-flex items-center gap-1 cursor-pointer"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            <span>تحديث</span>
          </button>
        </div>

        {loading && requests.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#8E93A2] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#D4A853]" />
            <span>جاري تحميل مكتبتك...</span>
          </div>
        ) : requests.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#8E93A2]">
            لا توجد طلبات محفوظة بعد. ابدأ محادثة مع المنتج الذكي لحفظ أول عمل لك.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-[340px] overflow-y-auto">
            {requests.map((req) => {
              const isSelected = req.requestId === activeRequestId;
              return (
                <div
                  key={req.requestId}
                  className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                    isSelected
                      ? 'border-[#D4A853]/70 bg-[#171510]'
                      : 'border-[#202433] bg-[#131722] hover:border-[#2E3448]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectRequest(req)}
                      className="text-start flex-1 min-w-0 cursor-pointer"
                    >
                      <p className="text-xs font-bold text-[#F5F2EB] truncate">{req.title}</p>
                      <p className="text-[11px] text-[#8E93A2] mt-0.5 line-clamp-2">
                        {req.latestSummaryAr || `${req.workType || 'عمل موسيقي'} · ${req.musicalStyle || ''}`}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRequest(req.requestId)}
                      title="حذف الطلب"
                      className="p-1.5 rounded-lg text-[#7C808E] hover:text-red-400 hover:bg-[#1A1D28] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-[#D4A853] font-semibold">
                      {STATUS_LABELS_AR[req.status] || req.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectRequest(req)}
                      className="text-[#C8C3B8] hover:text-[#F5F2EB] underline cursor-pointer"
                    >
                      فتح ومتابعة
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Historical Prompt Versions for Active Request */}
      {promptVersions.length > 0 && (
        <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F5F2EB]">
            <History className="w-4 h-4 text-[#D4A853]" />
            <span>سجل نسخ البرومبت لهذا العمل ({promptVersions.length})</span>
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {promptVersions.map((pv) => (
              <div
                key={pv.versionId}
                className="rounded-xl border border-[#202433] bg-[#131722] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#D4A853]">
                    النسخة v{pv.versionNumber} · {pv.targetModel}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(pv.fullPromptEn);
                      setCopiedId(pv.versionId);
                      setTimeout(() => setCopiedId(null), 1800);
                    }}
                    className="text-[11px] text-[#C8C3B8] hover:text-[#F5F2EB] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedId === pv.versionId ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#9B968C] flex items-center gap-1">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>{pv.reasonAr || pv.summaryAr}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
