import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Disc3,
  Download,
  FileText,
  Film,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getCoverForTrack } from '../../data/catalog';
import {
  getProducerAuthHeaders,
  LIFECYCLE_STATUS_LABELS_AR,
  Lyria4StudioEditPayloadClient,
  LyriaCapabilitiesClient,
  PreparedRevisionPlanClient,
  PreviewSlotNumber,
  ProducerCatalogClient,
  ProducerPreviewClient,
  ProducerSpecClient,
  RevisionActionId,
} from './producerTypes';
import { Lyria4MultiTurnStudioPanel } from './Lyria4MultiTurnStudioPanel';
import { VerticalReelExportModal } from './VerticalReelExportModal';

interface ShaylaPreviewScreenProps {
  spec: ProducerSpecClient;
  catalog: ProducerCatalogClient | null;
  capabilities: LyriaCapabilitiesClient | null;
  previews: ProducerPreviewClient[];
  activePreviewId: string | null;
  pendingRevisionPlan: PreparedRevisionPlanClient | null;
  lastRevisionNoticeAr: string | null;
  busy: boolean;
  onSelectPreviewSlot: (preview: ProducerPreviewClient) => void;
  onGenerateForSlot: (slotNumber: PreviewSlotNumber) => Promise<void>;
  onRatePreview: (previewId: string, rating: number) => Promise<void>;
  onPrepareRevision: (
    actionId: RevisionActionId,
    customNoteAr?: string,
    targetMusicalStyle?: string
  ) => Promise<void>;
  onConfirmPreparedRevision: (targetSlot: PreviewSlotNumber) => Promise<void>;
  onCancelPreparedRevision: () => void;
  onRunLyria4Edit: (payload: Lyria4StudioEditPayloadClient) => Promise<void>;
}

const PRIMARY_POST_LISTEN_ACTIONS: RevisionActionId[] = [
  'more_energy',
  'stronger_voice',
  'faster_tempo',
  'slower_tempo',
  'lighter_arrangement',
  'clearer_vocals',
  'change_musical_style',
  'regenerate',
];

function formatTimeSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatIsoTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatByteSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const ShaylaPreviewScreen: React.FC<ShaylaPreviewScreenProps> = ({
  spec,
  catalog,
  capabilities,
  previews,
  activePreviewId,
  pendingRevisionPlan,
  lastRevisionNoticeAr,
  busy,
  onSelectPreviewSlot,
  onGenerateForSlot,
  onRatePreview,
  onPrepareRevision,
  onConfirmPreparedRevision,
  onCancelPreparedRevision,
  onRunLyria4Edit,
}) => {
  const realPreviews = previews.filter((p) => !p.isMockTest && p.countsTowardRealQuota !== false);
  const mockPreviews = previews.filter((p) => p.isMockTest);

  const activePreview =
    previews.find((p) => p.previewId === activePreviewId) ||
    previews.find((p) => p.isSelected) ||
    previews[0] ||
    null;

  // Display the 3-slot comparison grid strictly within the active preview's pool (Real vs Mock QA)
  const visiblePool = activePreview?.isMockTest ? mockPreviews : realPreviews;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);

  const [revisionNote, setRevisionNote] = useState('');
  const [showStylePicker, setShowStylePicker] = useState(false);
  const [showSungTranscript, setShowSungTranscript] = useState(false);
  const [reelModalOpen, setReelModalOpen] = useState(false);
  const [selectedTargetStyle, setSelectedTargetStyle] = useState<string>(
    spec.musicalStyle || 'najdi_authentic'
  );
  const [revisionTargetSlot, setRevisionTargetSlot] = useState<PreviewSlotNumber>(2);

  // Compute recommended next free slot inside the active pool when a revision plan opens
  useEffect(() => {
    if (!pendingRevisionPlan) return;
    const used = new Set(visiblePool.map((p) => p.slotNumber));
    if (!used.has(2)) setRevisionTargetSlot(2);
    else if (!used.has(3)) setRevisionTargetSlot(3);
    else setRevisionTargetSlot(activePreview?.slotNumber === 1 ? 2 : 3);
  }, [pendingRevisionPlan, visiblePool, activePreview?.slotNumber]);

  // STRICT REAL-SINGING GATE: Only stream genuine Google Lyria audio (NEVER mock/synthetic test tones)
  const canStreamAudio = Boolean(
    activePreview?.audioUrl &&
      activePreview.generationStatus === 'ready' &&
      activePreview.isTrueLyriaAudio === true &&
      !activePreview.isMockTest
  );

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(activePreview?.durationSec || 0);
    setAudioError(null);

    if (canStreamAudio && activePreview?.audioUrl) {
      setAudioLoading(true);
      (async () => {
        try {
          const headers = await getProducerAuthHeaders();
          delete headers['Content-Type'];
          const resp = await fetch(activePreview.audioUrl!, { headers });
          if (!resp.ok) throw new Error('تعذر تحميل المسار الصوتي للمعاينة.');
          const blob = await resp.blob();
          createdUrl = URL.createObjectURL(blob);
          if (active) setAudioBlobUrl(createdUrl);
        } catch (err) {
          if (active) {
            setAudioBlobUrl(null);
            setAudioError(
              err instanceof Error ? err.message : 'تعذر تحميل الصوت للمعاينة.'
            );
          }
        } finally {
          if (active) setAudioLoading(false);
        }
      })();
    } else {
      setAudioBlobUrl(null);
      setAudioLoading(false);
    }

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [activePreview?.previewId, activePreview?.audioUrl, canStreamAudio]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted, audioBlobUrl]);

  const togglePlayPause = async () => {
    const el = audioRef.current;
    if (!el || !audioBlobUrl) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleReplay = async () => {
    const el = audioRef.current;
    if (!el || !audioBlobUrl) return;
    el.currentTime = 0;
    setCurrentTime(0);
    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeek = (nextSec: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = nextSec;
    setCurrentTime(nextSec);
  };

  const handleDownloadRealAudio = () => {
    if (!audioBlobUrl || !canStreamAudio || !activePreview) return;
    const ext = activePreview.mimeType === 'audio/wav' ? 'wav' : 'mp3';
    const rawName = (activePreview.title || spec.title || 'sheelati-lyria4-track')
      .replace(/[\\/:*?"<>|]+/g, '')
      .trim()
      .slice(0, 60);
    const fileName = `${rawName || 'sheelati-lyria4-track'}-v${activePreview.promptVersionNumber}.${ext}`;
    const anchor = document.createElement('a');
    anchor.href = audioBlobUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const labelOf = (list: Array<{ id: string; labelAr: string }> | undefined, id?: string) =>
    list?.find((x) => x.id === id)?.labelAr || id || '';

  const trackTitle = activePreview?.title || spec.title || 'شيلة جديدة';
  const styleLabel =
    labelOf(catalog?.musicalStyles, activePreview?.musicalStyle || spec.musicalStyle) ||
    'هوية سعودية خليجية';
  const workTypeLabel = labelOf(catalog?.workTypes, spec.workType) || 'شيلة';
  const dialectLabel = activePreview?.dialect || spec.dialect || 'خليجية سعودية';
  const coverSrc = getCoverForTrack(trackTitle, `${spec.workType || ''} ${spec.musicalStyle || ''}`);

  const primaryRevisionActions = PRIMARY_POST_LISTEN_ACTIONS.map((id) => {
    const found = catalog?.revisionActions.find((a) => a.id === id);
    return (
      found || {
        id,
        labelAr: id,
        shortHintAr: '',
        supportsLyria4MultiTurn: false,
      }
    );
  });

  if (!activePreview) return null;

  const providerDisplayText = activePreview.isMockTest
    ? activePreview.displayProviderLabelAr || 'محرك الاختبار المحلي (Mock QA — ليس Google Lyria)'
    : activePreview.displayProviderLabelAr || `Google ${activePreview.providerModel}`;

  const lifecycleLabelAr = activePreview.isMockTest && activePreview.generationStatus !== 'failed'
    ? 'اختبار واجهات فقط (لم يُنتَج صوت بعد)'
    : activePreview.lifecycleStatus
    ? LIFECYCLE_STATUS_LABELS_AR[activePreview.lifecycleStatus]
    : activePreview.generationStatus === 'ready' && activePreview.isTrueLyriaAudio
    ? 'مكتمل — غناء حقيقي (Completed)'
    : activePreview.generationStatus === 'failed'
    ? 'فشل (Failed)'
    : 'لم يتم إنتاج الشيلة بعد';

  return (
    <div className="space-y-4">
      {/* 1. Dedicated Shayla Preview & Audio Player Card */}
      <div className="rounded-2xl border border-[#242938] bg-[#0F121B] overflow-hidden">
        {/* Top Album Identity Row */}
        <div className="p-5 flex flex-col sm:flex-row gap-4 items-start border-b border-[#1D2231]">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden border border-[#D4A853]/30 bg-[#171B28] shrink-0 flex items-center justify-center">
            {!coverError ? (
              <img
                src={coverSrc}
                alt={trackTitle}
                onError={() => setCoverError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Disc3 className="w-10 h-10 text-[#D4A853]/70" />
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div className="text-[11px] font-bold text-[#D4A853]">
              {activePreview.isMockTest
                ? `اختبار واجهات وحالات النظام (Mock UI — بدون صوت تجريبي) · النسخة v${activePreview.promptVersionNumber}`
                : canStreamAudio
                ? `شاشة معاينة العمل الغنائي المكتمل · النسخة v${activePreview.promptVersionNumber}`
                : `شاشة معاينة الشيلة · النسخة v${activePreview.promptVersionNumber}`}
            </div>
            <h3 className="font-display text-lg font-extrabold text-[#F5F2EB] leading-snug truncate">
              {trackTitle}
            </h3>
            <p className="text-xs text-[#A9A295] flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{workTypeLabel}</span>
              <span className="text-[#3C4257]">·</span>
              <span>{styleLabel}</span>
              <span className="text-[#3C4257]">·</span>
              <span>لهجة {dialectLabel}</span>
              {canStreamAudio && (
                <>
                  <span className="text-[#3C4257]">·</span>
                  <span className="tabular-nums text-[#E5DFD2]">
                    مدة التسجيل الفعلية: {formatTimeSec(duration || activePreview.durationSec || 0)}
                  </span>
                  <span className="text-[#3C4257]">·</span>
                  <span className="font-mono uppercase text-[11px] text-[#D4A853]">
                    {activePreview.mimeType === 'audio/wav' ? 'WAV' : 'MP3'}
                    {activePreview.byteSize ? ` · ${formatByteSize(activePreview.byteSize)}` : ''}
                  </span>
                </>
              )}
            </p>
            <p className="text-[11px] text-[#8E93A2] tabular-nums">
              المصدر: {providerDisplayText} · الخانة {activePreview.slotNumber} من 3
            </p>
          </div>
        </div>

        {/* 3-Preview Slot Comparison Switcher (Strictly Separated Real vs Mock Quota) */}
        <div className="px-5 py-3.5 bg-[#0C0F17] border-b border-[#1D2231] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9B968C]">
            <span className="font-bold text-[#E5DFD2]">
              {activePreview.isMockTest
                ? 'خانات الاختبار التقني الثلاث (Mock QA — معزولة عن حصة المعاينات الحقيقية)'
                : 'المعاينات الحقيقية الثلاث للعمل (للمقارنة والاختيار)'}
            </span>
            <span className="tabular-nums text-[#D4A853] font-semibold">
              المعاينات الحقيقية المستهلكة: {realPreviews.length} / 3
              {mockPreviews.length > 0 ? ` · اختبار Mock: ${mockPreviews.length} / 3` : ''}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {([1, 2, 3] as PreviewSlotNumber[]).map((slot) => {
              const slotPreview = visiblePool.find((p) => p.slotNumber === slot);
              const isCurrent = activePreview.slotNumber === slot;

              if (slotPreview) {
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onSelectPreviewSlot(slotPreview)}
                    className={`rounded-xl border px-3 py-2.5 text-start transition-colors cursor-pointer ${
                      isCurrent
                        ? 'border-[#D4A853] bg-[#1B1710] text-[#F5F2EB]'
                        : 'border-[#232838] bg-[#121622] hover:border-[#D4A853]/50 text-[#C8C3B8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold">
                        {slotPreview.isMockTest ? `اختبار ${slot}` : `معاينة ${slot}`}
                      </span>
                      {slotPreview.generationStatus === 'ready' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : slotPreview.generationStatus === 'failed' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#D4A853] shrink-0" />
                      )}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-[#8E93A2] tabular-nums">
                      <span>v{slotPreview.promptVersionNumber}</span>
                      <span>
                        {slotPreview.rating ? `${slotPreview.rating}/5 ★` : slotPreview.variant}
                      </span>
                    </div>
                  </button>
                );
              }

              return (
                <button
                  key={slot}
                  type="button"
                  disabled={busy}
                  onClick={() => onGenerateForSlot(slot)}
                  className="rounded-xl border border-dashed border-[#2C3245] bg-[#10131D] hover:border-[#D4A853]/70 px-3 py-2.5 text-start transition-colors cursor-pointer disabled:opacity-45"
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold text-[#D4A853]">
                    <span>{activePreview.isMockTest ? `اختبار ${slot}` : `معاينة ${slot}`}</span>
                    <Plus className="w-3.5 h-3.5" />
                  </div>
                  <div className="mt-1 text-[10px] text-[#8E93A2]">
                    {activePreview.isMockTest ? 'إنشاء اختبار Mock ($0)' : 'إنتاج نسخة إضافية'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom In-App Audio Player (STRICTLY Genuine Google Lyria Sung Audio ONLY — Zero Synthetic/Test Tones) */}
        <div className="p-5 space-y-4">
          {canStreamAudio ? (
            <div className="rounded-xl border border-[#262C3D] bg-[#0B0D14] p-4 space-y-3.5">
              <audio
                ref={audioRef}
                src={audioBlobUrl || undefined}
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) setDuration(d);
                }}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onEnded={() => setIsPlaying(false)}
                onPause={() => setIsPlaying(false)}
                onPlay={() => setIsPlaying(true)}
              />

              {audioLoading ? (
                <div className="flex items-center justify-center gap-2 py-4 text-xs text-[#A9A295]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4A853]" />
                  <span>جارٍ تجهيز مشغّل المعاينة الآمن...</span>
                </div>
              ) : audioError ? (
                <p className="text-xs text-red-300 text-center py-3">{audioError}</p>
              ) : (
                <>
                  {/* Progress Scrubber */}
                  <div className="space-y-1.5">
                    <input
                      type="range"
                      dir="ltr"
                      aria-label="شريط تقدم المعاينة الصوتية"
                      min={0}
                      max={Math.max(duration || activePreview.durationSec || 1, 0.1)}
                      step={0.05}
                      value={Math.min(currentTime, duration || activePreview.durationSec || 1)}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      className="w-full accent-[#D4A853] cursor-pointer h-1.5"
                    />
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#9B968C]">
                      <span>{formatTimeSec(currentTime)}</span>
                      <span>{formatTimeSec(duration || activePreview.durationSec || 0)}</span>
                    </div>
                  </div>

                  {/* Transport Controls: Play/Pause, Replay, Volume */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={togglePlayPause}
                        disabled={!audioBlobUrl}
                        aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل المعاينة'}
                        className="w-11 h-11 rounded-full bg-[#D4A853] hover:bg-[#E4BC6A] text-[#0B0C10] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45"
                      >
                        {isPlaying ? (
                          <Pause className="w-5 h-5 fill-current" />
                        ) : (
                          <Play className="w-5 h-5 fill-current ms-0.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleReplay}
                        disabled={!audioBlobUrl}
                        className="px-3 py-2 rounded-xl border border-[#262C3E] bg-[#141824] hover:border-[#D4A853]/60 text-xs font-bold text-[#E5DFD2] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#D4A853]" />
                        <span>إعادة الاستماع</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadRealAudio}
                        disabled={!audioBlobUrl}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D4A853]/45 bg-[#1B170D] hover:bg-[#262010] text-xs font-bold text-[#F2D186] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        <Download className="w-3.5 h-3.5 text-[#D4A853]" />
                        <span>
                          تحميل {activePreview.mimeType === 'audio/wav' ? 'WAV' : 'MP3'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setReelModalOpen(true)}
                        disabled={!audioBlobUrl}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-[#2D354B] bg-[#141926] hover:border-[#D4A853]/65 text-xs font-bold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        <Film className="w-3.5 h-3.5 text-[#D4A853]" />
                        <span>فيديو ريلز 9:16</span>
                      </button>
                    </div>

                    {/* Volume Control */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMuted((m) => !m)}
                        aria-label={muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
                        className="p-1.5 rounded-lg text-[#C8C3B8] hover:text-[#D4A853] cursor-pointer"
                      >
                        {muted || volume === 0 ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                      <input
                        type="range"
                        dir="ltr"
                        aria-label="مستوى الصوت"
                        min={0}
                        max={1}
                        step={0.05}
                        value={muted ? 0 : volume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setVolume(v);
                          if (v > 0 && muted) setMuted(false);
                        }}
                        className="w-24 accent-[#D4A853] cursor-pointer"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-[#7D8291]">
                    تم حفظ ملف الصوت الغنائي الحقيقي في مكتبة المستخدم — يمكنك الاستماع المتكرر داخل التطبيق في أي وقت.
                  </p>
                </>
              )}
            </div>
          ) : activePreview.generationStatus === 'failed' ? (
            <div className="rounded-xl border border-red-500/35 bg-red-950/25 p-4 space-y-2">
              <p className="text-xs font-bold text-red-200">
                لم يتم إنتاج الأغنية بعد — تعذر إتمام التوليد ({lifecycleLabelAr})
              </p>
              <p className="text-xs text-red-200/85 leading-relaxed">
                {activePreview.explanationAr}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[#D4A853]/35 bg-[#16130C] p-4 space-y-3">
              <p className="text-sm font-extrabold text-[#F5DFAA]">
                لم يتم إنتاج الأغنية بعد. يرجى التحقق من تفعيل محرك الغناء.
              </p>
              <p className="text-xs text-[#D5C9AA] leading-relaxed">
                {activePreview.isMockTest
                  ? 'وضع Mock مخصص لاختبار الواجهات وحالات النظام فقط (بدون تشغيل أي نغمة اصطناعية أو ملف تجريبي بديلاً عن الغناء الحقيقي، ولا يُحتسب ضمن المعاينات الحقيقية الثلاث).'
                  : 'تم حفظ المواصفات والكلمات وبرومبت الإنتاج بنجاح دون استهلاك أي رصيد. لن يتم تشغيل أي نغمة إلكترونية أو صوت تجريبي بديلاً عن الشيلة المغناة حتى يتم تفعيل محرك Google Lyria الفعلي.'}
              </p>
              <button
                type="button"
                onClick={() => setReelModalOpen(true)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D4A853]/45 bg-[#1E190E] hover:bg-[#282112] text-xs font-bold text-[#F5DFAA] inline-flex items-center gap-2 cursor-pointer"
              >
                <Film className="w-4 h-4 text-[#D4A853]" />
                <span>معاينة تصميم فيديو الريلز 9:16 (سناب وتيك توك)</span>
              </button>
            </div>
          )}

          {/* Independent Preview Record Metadata & Timestamped State Timeline */}
          <div className="rounded-xl border border-[#1E2332] bg-[#0B0D14] p-3.5 space-y-2.5 text-[11px]">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
              <div>
                <span className="text-[#7F8596] block">Preview ID</span>
                <span className="font-mono text-[#E5DFD2] break-all">{activePreview.previewId}</span>
              </div>
              <div>
                <span className="text-[#7F8596] block">Generation Job</span>
                <span className="font-mono text-[#E5DFD2] break-all">{activePreview.jobId}</span>
              </div>
              <div>
                <span className="text-[#7F8596] block">Prompt Version</span>
                <span className="font-mono text-[#D4A853] font-bold">
                  v{activePreview.promptVersionNumber} ({activePreview.promptVersionId.slice(0, 12)})
                </span>
              </div>
              <div>
                <span className="text-[#7F8596] block">حالة الإنتاج</span>
                <span
                  className={`font-bold ${
                    activePreview.generationStatus === 'failed'
                      ? 'text-red-300'
                      : activePreview.generationStatus === 'ready'
                      ? 'text-emerald-300'
                      : 'text-[#D4A853]'
                  }`}
                >
                  {lifecycleLabelAr}
                </span>
              </div>
            </div>

            {activePreview.stateHistory && activePreview.stateHistory.length > 0 && (
              <div className="pt-2 border-t border-[#1A1F2E] space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#9B968C]">
                  <Clock className="w-3 h-3 text-[#D4A853]" />
                  <span>السجل الزمني لانتقال الحالات ({formatIsoTimeShort(activePreview.createdAt)} → {formatIsoTimeShort(activePreview.updatedAt)})</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  {activePreview.stateHistory.map((st, idx) => (
                    <span
                      key={`${st.status}-${st.phaseStatus}-${idx}`}
                      className="px-2 py-0.5 rounded bg-[#131826] border border-[#22283A] text-[#C8C3B8] tabular-nums"
                    >
                      {st.status} · {formatIsoTimeShort(st.timestamp)}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Star Rating Control (1-5 Stars Persisted to Firestore + Server) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#1D2231]">
            <span className="text-xs font-bold text-[#E2DDD2]">تقييمك لهذه المعاينة:</span>
            <div className="flex items-center gap-1" role="radiogroup" aria-label="تقييم النتيجة من ٥ نجوم">
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = (activePreview.rating || 0) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => onRatePreview(activePreview.previewId, star)}
                    aria-label={`تقييم ${star} من 5 نجوم`}
                    className="p-1 rounded-md hover:scale-110 transition-transform cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        filled ? 'text-[#D4A853] fill-[#D4A853]' : 'text-[#444B60]'
                      }`}
                    />
                  </button>
                );
              })}
              {activePreview.rating ? (
                <span className="text-xs font-bold text-[#D4A853] ms-2 tabular-nums">
                  {activePreview.rating}/5
                </span>
              ) : (
                <span className="text-[11px] text-[#7F8596] ms-2">اختر تقييمك</span>
              )}
            </div>
          </div>

          {/* Approved Verbatim Lyrics Display */}
          {spec.approvedLyrics.trim() && (
            <div className="rounded-xl border border-[#1E2332] bg-[#0B0D14] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-[#D4A853]">الكلمات المعتمدة</h4>
                <span className="text-[11px] text-[#7F8596] tabular-nums">
                  {spec.approvedLyrics.split('\n').filter(Boolean).length} سطر
                </span>
              </div>
              <p className="text-xs text-[#E5DFD2] leading-7 whitespace-pre-wrap max-h-44 overflow-y-auto">
                {spec.approvedLyrics}
              </p>
            </div>
          )}

          {/* Collapsible Sung Lyrics Transcript Returned by Google Lyria 4 */}
          {canStreamAudio && activePreview.sungLyricsTranscript?.trim() && (
            <div className="rounded-xl border border-[#242B3E] bg-[#0B0D14] px-4 py-3 space-y-2">
              <button
                type="button"
                onClick={() => setShowSungTranscript((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-xs font-bold text-[#E2DDD2] hover:text-[#D4A853] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#D4A853]" />
                  <span>كلمات الغناء المستخرجة من تسجيل Google {activePreview.providerModel}</span>
                </span>
                {showSungTranscript ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
              {showSungTranscript && (
                <p className="text-xs text-[#D6D1C6] leading-7 whitespace-pre-wrap max-h-44 overflow-y-auto pt-2 border-t border-[#1C2130]">
                  {activePreview.sungLyricsTranscript}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 1b. Google Lyria 4 Multi-Turn Studio Editing Panel (Inpaint, Extend, Stems, Section Lyrics) */}
      <Lyria4MultiTurnStudioPanel
        activePreview={activePreview}
        trackDurationSec={duration || activePreview.durationSec || spec.durationSec || 120}
        busy={busy}
        onRunLyria4Edit={onRunLyria4Edit}
      />

      {/* 2. Post-Listen User Revision Options (8 Required Arabic Actions + 2-Step Confirmation) */}
      <div className="rounded-2xl border border-[#1E2230] bg-[#0F121A] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#D4A853]" />
            <h3 className="text-sm font-extrabold text-[#F5F2EB]">خيارات التعديل بعد الاستماع</h3>
          </div>
          <span className="text-[11px] text-[#8E93A2]">تعديل مع تأكيد قبل التنفيذ</span>
        </div>

        {lastRevisionNoticeAr && (
          <div className="rounded-xl border border-[#2A3042] bg-[#131826] p-3 text-xs text-[#D6D1C6] leading-relaxed">
            {lastRevisionNoticeAr}
          </div>
        )}

        <input
          type="text"
          value={revisionNote}
          onChange={(e) => setRevisionNote(e.target.value)}
          placeholder="ملاحظة إضافية للتعديل (اختياري: مثلاً إبراز الدف في المقدمة)"
          className="w-full rounded-xl border border-[#262B3A] bg-[#0B0D13] px-3 py-2.5 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
        />

        {/* Inline Target Musical Style Selector when user chooses «أريد تغيير اللون الموسيقي» */}
        {showStylePicker && catalog?.musicalStyles && (
          <div className="rounded-xl border border-[#D4A853]/40 bg-[#15130E] p-3.5 space-y-2.5">
            <p className="text-xs font-bold text-[#F0D9A3]">اختر اللون الموسيقي الجديد:</p>
            <div className="flex flex-wrap gap-2">
              {catalog.musicalStyles.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedTargetStyle(st.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    selectedTargetStyle === st.id
                      ? 'border-[#D4A853] bg-[#D4A853] text-[#0B0C10]'
                      : 'border-[#2B3040] bg-[#121622] text-[#E2DDD2]'
                  }`}
                >
                  {st.labelAr}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onPrepareRevision(
                    'change_musical_style',
                    revisionNote.trim() || undefined,
                    selectedTargetStyle
                  );
                  setShowStylePicker(false);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#D4A853] text-[#0B0C10] text-xs font-extrabold cursor-pointer"
              >
                تجهيز التعديل باللون المختار
              </button>
              <button
                type="button"
                onClick={() => setShowStylePicker(false)}
                className="px-3 py-1.5 rounded-lg border border-[#2A3040] text-xs text-[#A9A295] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {primaryRevisionActions.map((act) => (
            <button
              key={act.id}
              type="button"
              disabled={busy}
              onClick={async () => {
                if (act.id === 'change_musical_style') {
                  setShowStylePicker((v) => !v);
                  return;
                }
                await onPrepareRevision(act.id, revisionNote.trim() || undefined);
              }}
              title={act.shortHintAr}
              className="px-3.5 py-2.5 rounded-xl border border-[#242938] bg-[#141824] hover:border-[#D4A853]/70 text-xs font-semibold text-[#EAE5DA] text-start flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45 transition-colors"
            >
              <span>{act.labelAr}</span>
              <RefreshCw className="w-3.5 h-3.5 text-[#D4A853] shrink-0" />
            </button>
          ))}
        </div>

        {/* Step 2 Explicit Confirmation Box before Running Any Revision Generation */}
        {pendingRevisionPlan && (
          <div className="rounded-xl border border-[#D4A853]/60 bg-[#17140D] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold text-[#F5DFAA]">
                مراجعة وتأكيد التعديل: {pendingRevisionPlan.actionLabelAr} (النسخة v
                {pendingRevisionPlan.composedPrompt.versionNumber})
              </h4>
            </div>

            <p className="text-xs text-[#E3D7BC] leading-relaxed">
              {pendingRevisionPlan.capabilityExplanationAr}
            </p>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#B9AF9B]">
                حفظ النسخة المعدّلة في خانة المعاينة (تبقى المعاينات السابقة محفوظة للمقارنة):
              </span>
              <div className="grid grid-cols-3 gap-2">
                {([1, 2, 3] as PreviewSlotNumber[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRevisionTargetSlot(s)}
                    className={`py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                      revisionTargetSlot === s
                        ? 'border-[#D4A853] bg-[#D4A853] text-[#0B0C10]'
                        : 'border-[#2F2B21] bg-[#0F0D09] text-[#D4CBB7]'
                    }`}
                  >
                    معاينة {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onConfirmPreparedRevision(revisionTargetSlot);
                  setRevisionNote('');
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#D4A853] hover:bg-[#E4BC6A] text-[#0B0C10] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>اعتماد التعديل وإنتاج المعاينة {revisionTargetSlot}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onCancelPreparedRevision}
                className="py-2.5 px-3.5 rounded-xl border border-[#353127] bg-[#12100B] text-xs font-semibold text-[#C8C0AE] cursor-pointer"
              >
                تراجع
              </button>
            </div>
          </div>
        )}

        {capabilities && (
          <p className="text-[11px] text-[#7D8291] leading-relaxed">
            المحرك الأساسي: {capabilities.activeModel}
            {capabilities.fallbackModel ? ` · الاحتياطي الموثّق: ${capabilities.fallbackModel}` : ''}. يتم الحفاظ على الكلمات المعتمدة حرفياً والاحتفاظ بجميع المعاينات السابقة للمقارنة.
          </p>
        )}
      </div>

      {/* 3. 9:16 Vertical Reels & Snapchat Video Export Studio */}
      <VerticalReelExportModal
        open={reelModalOpen}
        onClose={() => setReelModalOpen(false)}
        title={trackTitle}
        subtitleAr={`${workTypeLabel} · ${styleLabel} · لهجة ${dialectLabel}`}
        coverSrc={coverSrc}
        approvedLyrics={spec.approvedLyrics}
        audioBlobUrl={audioBlobUrl}
        hasRealAudio={canStreamAudio && Boolean(audioBlobUrl)}
        durationSec={duration || activePreview.durationSec || spec.durationSec || 30}
      />
    </div>
  );
};
