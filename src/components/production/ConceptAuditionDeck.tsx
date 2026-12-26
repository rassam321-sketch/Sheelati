import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Pause, Play, RefreshCw, Sparkles, Volume2 } from 'lucide-react';
import { StudioType } from './VocalLyricsMelodyEditor';
import { ProductionJobSummary } from './StudioRefinementPanel';

interface ConceptAuditionDeckProps {
  activeJob: ProductionJobSummary;
  selectedVariant: 'A' | 'B' | 'C';
  studioType: StudioType;
  subGenre: string;
  title: string;
  regionalStyle: string;
  mood: string;
  voiceProfileId: string;
  vocalBalance: number;
  masteringWarmth: number;
  onSelectConcept: (variant: 'A' | 'B' | 'C') => void;
}

interface CachedClip {
  url: string;
  isBlob: boolean;
  peaks: number[];
  duration: number;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function defaultPeaks(variant: 'A' | 'B' | 'C', count = 34): number[] {
  const phase = variant === 'A' ? 0.35 : variant === 'B' ? 0.55 : 0.78;
  return Array.from({ length: count }, (_, i) =>
    Math.max(0.18, Math.min(0.95, 0.28 + Math.abs(Math.sin(i * phase + 0.6)) * 0.62))
  );
}

async function extractPeaks(buffer: ArrayBuffer, barCount = 34): Promise<number[]> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return defaultPeaks('A', barCount);
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(buffer.slice(0));
      const ch = decoded.getChannelData(0);
      const block = Math.max(1, Math.floor(ch.length / barCount));
      const raw: number[] = [];
      let maxVal = 0.001;
      for (let i = 0; i < barCount; i++) {
        const start = i * block;
        const end = Math.min(ch.length, start + block);
        const step = Math.max(1, Math.floor((end - start) / 120));
        let sumSq = 0;
        let n = 0;
        for (let j = start; j < end; j += step) {
          sumSq += ch[j] * ch[j];
          n++;
        }
        const rms = n > 0 ? Math.sqrt(sumSq / n) : 0;
        raw.push(rms);
        if (rms > maxVal) maxVal = rms;
      }
      return raw.map((v) => Math.max(0.16, Math.min(1, v / maxVal)));
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return defaultPeaks('A', barCount);
  }
}

export const ConceptAuditionDeck: React.FC<ConceptAuditionDeckProps> = ({
  activeJob,
  selectedVariant,
  studioType,
  subGenre,
  title,
  regionalStyle,
  mood,
  voiceProfileId,
  vocalBalance,
  masteringWarmth,
  onSelectConcept,
}) => {
  const [playingVariant, setPlayingVariant] = useState<'A' | 'B' | 'C' | null>(null);
  const [loadingVariant, setLoadingVariant] = useState<'A' | 'B' | 'C' | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(14);
  const [clipError, setClipError] = useState<string | null>(null);
  const [clips, setClips] = useState<Partial<Record<'A' | 'B' | 'C', CachedClip>>>({});

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clipsRef = useRef<Partial<Record<'A' | 'B' | 'C', CachedClip>>>({});
  const abortRef = useRef<AbortController | null>(null);

  // Reset cached preview clips when switching to a different job
  useEffect(() => {
    abortRef.current?.abort();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    (['A', 'B', 'C'] as const).forEach((v) => {
      const existing = clipsRef.current[v];
      if (existing?.isBlob) URL.revokeObjectURL(existing.url);
    });
    clipsRef.current = {};
    setClips({});
    setPlayingVariant(null);
    setLoadingVariant(null);
    setCurrentTime(0);
    setClipError(null);
  }, [activeJob.jobId]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      (['A', 'B', 'C'] as const).forEach((v) => {
        const existing = clipsRef.current[v];
        if (existing?.isBlob) URL.revokeObjectURL(existing.url);
      });
    };
  }, []);

  const stopPlayback = () => {
    abortRef.current?.abort();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPlayingVariant(null);
    setLoadingVariant(null);
  };

  const loadAndPlayConcept = async (
    concept: ProductionJobSummary['concepts'][number],
    forceRefresh = false
  ) => {
    setClipError(null);
    const v = concept.variant;

    if (!forceRefresh && playingVariant === v) {
      stopPlayback();
      return;
    }

    stopPlayback();

    try {
      let cached = !forceRefresh ? clipsRef.current[v] : undefined;

      if (!concept.audioUrl || concept.canonicalClassification !== 'true_melodic_singing') {
        setClipError('لم يتم إنتاج الأغنية بعد. يرجى التحقق من تفعيل محرك الغناء.');
        return;
      }

      if (!cached) {
        setLoadingVariant(v);
        cached = {
          url: concept.audioUrl,
          isBlob: false,
          peaks: defaultPeaks(v),
          duration: activeJob.durationSec || 30,
        };
        clipsRef.current[v] = cached;
        setClips({ ...clipsRef.current });
      }

      setLoadingVariant(null);
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const el = audioRef.current;
      el.src = cached.url;
      el.currentTime = 0;
      setCurrentTime(0);
      setDuration(cached.duration);

      el.onloadedmetadata = () => {
        if (el.duration && Number.isFinite(el.duration)) {
          setDuration(el.duration);
        }
      };
      el.ontimeupdate = () => {
        setCurrentTime(el.currentTime);
      };
      el.onended = () => {
        setPlayingVariant(null);
        setCurrentTime(0);
      };
      el.onerror = () => {
        setPlayingVariant(null);
        setLoadingVariant(null);
        setClipError(`تعذر تشغيل مقطع التصور ${v} في المتصفح.`);
      };

      await el.play();
      setPlayingVariant(v);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setLoadingVariant(null);
      setPlayingVariant(null);
      setClipError(err instanceof Error ? err.message : 'تعذر تشغيل المعاينة الصوتية.');
    }
  };

  const handleSeek = (variant: 'A' | 'B' | 'C', ratio: number) => {
    if (playingVariant !== variant || !audioRef.current || !duration) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    audioRef.current.currentTime = clamped * duration;
    setCurrentTime(clamped * duration);
  };

  return (
    <div className="space-y-4">
      {activeJob.status === 'awaiting_paid_activation' && (
        <div className="rounded-xl bg-[#17150F] border border-[#D4A853]/40 p-3.5 text-xs text-[#EFE7D4] flex flex-wrap items-center justify-between gap-2">
          <span>
            لم يتم إنتاج الأغنية بعد. يرجى التحقق من تفعيل محرك الغناء. (تم إيقاف النغمات الاصطناعية البديلة، ويمكنك مراجعة التصورات الثلاثة A / B / C واختيار الأنسب).
          </span>
        </div>
      )}

      {clipError && (
        <div className="rounded-lg bg-red-950/30 border border-red-500/30 px-3 py-2 text-xs text-red-200">
          {clipError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {activeJob.concepts.map((concept) => {
          const v = concept.variant;
          const isPicked = selectedVariant === v;
          const isPlaying = playingVariant === v;
          const isLoading = loadingVariant === v;
          const cached = clips[v];
          const peaks = cached?.peaks || defaultPeaks(v);
          const progressRatio = isPlaying && duration > 0 ? currentTime / duration : 0;

          return (
            <div
              key={v}
              className={`rounded-xl p-4 border flex flex-col justify-between gap-4 transition-colors ${
                isPicked
                  ? 'bg-[#17150F] border-[#D4A853] ring-1 ring-[#D4A853]/30'
                  : 'bg-[#12151E] border-[#222634]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#D4A853] inline-flex items-center gap-1.5">
                    <span>التصور {v}</span>
                    {isPicked && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#8E93A2]">
                    {concept.targetBpm} BPM · {concept.targetMaqam}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-[#F5F2EB]">{concept.conceptTitleAr}</h3>

                <div className="space-y-1.5 text-xs text-[#B6B0A3]">
                  <p>
                    <strong className="text-[#EAE5DA]">اللحن:</strong>{' '}
                    {concept.melodyDirectionAr}
                  </p>
                  <p>
                    <strong className="text-[#EAE5DA]">الأداء الصوتي:</strong>{' '}
                    {concept.performanceDirectionAr}
                  </p>
                  <p>
                    <strong className="text-[#EAE5DA]">التوزيع:</strong>{' '}
                    {concept.arrangementDirectionAr}
                  </p>
                </div>
              </div>

              {/* Audio Player ONLY when genuine true_melodic_singing audio exists */}
              <div className="space-y-3 pt-3 border-t border-[#1F2330]">
                {concept.audioUrl && concept.canonicalClassification === 'true_melodic_singing' ? (
                  <div className="rounded-xl bg-[#0B0D13] border border-[#1E222F] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => loadAndPlayConcept(concept)}
                        disabled={isLoading}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                          isPlaying
                            ? 'bg-[#D4A853] text-[#0B0C10]'
                            : 'bg-[#181D2B] hover:bg-[#232A3E] text-[#F5F2EB] border border-[#2B3246]'
                        }`}
                      >
                        {isLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isLoading
                            ? 'جارٍ التحضير...'
                            : isPlaying
                            ? 'إيقاف مؤقت'
                            : `استماع للتصور ${v}`}
                        </span>
                      </button>

                      <span className="font-mono text-[11px] tabular-nums text-[#A9A295]">
                        {isPlaying ? formatSec(currentTime) : '00:00'} /{' '}
                        {formatSec(cached?.duration || activeJob.durationSec || 30)}
                      </span>
                    </div>

                    <div
                      className="h-9 flex items-end gap-[2px] cursor-pointer select-none"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = (e.clientX - rect.left) / rect.width;
                        handleSeek(v, ratio);
                      }}
                    >
                      {peaks.map((amp, idx) => {
                        const barRatio = idx / peaks.length;
                        const active = isPlaying && barRatio <= progressRatio;
                        return (
                          <div
                            key={idx}
                            className={`flex-1 rounded-sm transition-colors ${
                              active
                                ? 'bg-[#D4A853]'
                                : isPlaying
                                ? 'bg-[#3A4156]'
                                : 'bg-[#252B3C]'
                            }`}
                            style={{ height: `${Math.round(amp * 100)}%` }}
                          />
                        );
                      })}
                    </div>

                    <p className="text-[10px] text-emerald-300 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span>غناء حقيقي مكتمل (true_melodic_singing)</span>
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#15120B] border border-[#D4A853]/30 p-3 text-[11px] text-[#E5D5AD] leading-relaxed">
                    لم يتم إنتاج الأغنية بعد. يرجى التحقق من تفعيل محرك الغناء.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    stopPlayback();
                    onSelectConcept(v);
                  }}
                  className={`w-full py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    isPicked
                      ? 'bg-[#D4A853] text-[#0B0C10]'
                      : 'bg-[#1B202E] hover:bg-[#252B3D] text-[#F5F2EB]'
                  }`}
                >
                  {isPicked
                    ? 'مختار — متابعة إلى التحرير (الخطوة ١١)'
                    : `اختيار التصور ${v} والتحرير`}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
