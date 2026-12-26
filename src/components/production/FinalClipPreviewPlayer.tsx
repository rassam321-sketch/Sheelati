import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  History,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { authFetch } from '../../lib/authFetch';
import { StudioType } from './VocalLyricsMelodyEditor';
import { ProductionJobSummary } from './StudioRefinementPanel';

type ClipSectionKind = 'intro' | 'verse' | 'chorus' | 'outro';

const CLIP_SECTIONS: Array<{
  id: ClipSectionKind;
  labelAr: string;
  descAr: string;
  liveRatioStart: number;
}> = [
  { id: 'intro', labelAr: 'المقدمة', descAr: 'دخلة الآلات والمقام التمهيدية', liveRatioStart: 0.0 },
  { id: 'verse', labelAr: 'الكوبليه', descAr: 'إيقاع الأبيات وتوازن اللحن', liveRatioStart: 0.25 },
  { id: 'chorus', labelAr: 'اللازمة', descAr: 'ذروة اللحن والتوزيع الكامل', liveRatioStart: 0.5 },
  { id: 'outro', labelAr: 'الخاتمة', descAr: 'قفلة العمل وتدرّج النهاية', liveRatioStart: 0.78 },
];

export interface FinalClipPreviewPlayerProps {
  studioType: StudioType;
  studioNameAr: string;
  subGenre: string;
  subGenreLabelAr: string;
  title: string;
  lyrics: string;
  zaffaNames?: { groomName?: string; brideName?: string; familyName?: string };
  dialect: string;
  voiceLabelAr: string;
  regionalStyle: string;
  maqam: string;
  mood: string;
  bpm: number;
  durationSec: number;
  preferredFormat: 'wav' | 'mp3';
  vocalBalance: number;
  masteringWarmth: number;
  activeJob: ProductionJobSummary | null;
  selectedVariant: 'A' | 'B' | 'C';
  onSelectVariant: (v: 'A' | 'B' | 'C') => void;
  onJumpToStep: (step: number) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function extractSectionLyricsPreview(
  rawLyrics: string,
  sectionKind: ClipSectionKind,
  studioType: StudioType,
  zaffaNames?: { groomName?: string; brideName?: string; familyName?: string }
): string[] {
  const lines = rawLyrics
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    if (studioType === 'zaffa') {
      const names = [zaffaNames?.groomName, zaffaNames?.brideName].filter(Boolean).join(' و ');
      return [
        names ? `زفة فاخرة خاصة بـ ${names}` : 'معاينة موسيقية ملكية لموكب الزفة الخليجية',
        'أضف أبيات الزفة في الخطوة ٢ لربطها باللحن عند تفعيل التوليد الغنائي الكامل.',
      ];
    }
    return [
      'لم يتم إدخال كلمات في الخطوة ٢ بعد — يمكنك الاستماع الآن للحن والمقام والتوزيع الفعلي.',
    ];
  }

  // Try matching explicit Arabic/English section headers first
  const headerMatchers: Record<ClipSectionKind, RegExp> = {
    intro: /\[?(المقدمة|مقدمة|مطلع|المطلع|intro)\]?/i,
    verse: /\[?(الكوبليه|كوبليه|المقطع|بيت|أبيات|verse)\]?/i,
    chorus: /\[?(اللازمة|لازمة|ترديد|رد|chorus|hook)\]?/i,
    outro: /\[?(الخاتمة|خاتمة|قفلة|النهاية|outro)\]?/i,
  };

  const isAnyHeader = (line: string) =>
    /^\[.*\]$/.test(line) ||
    /^(المقدمة|مقدمة|مطلع|المطلع|الكوبليه|كوبليه|المقطع|اللازمة|لازمة|ترديد|رد|الخاتمة|خاتمة)\s*[:\-ـ]?/i.test(
      line
    );

  const matchIdx = lines.findIndex((line) => headerMatchers[sectionKind].test(line));
  if (matchIdx !== -1) {
    const picked: string[] = [];
    for (let i = matchIdx + 1; i < lines.length && picked.length < 4; i++) {
      if (isAnyHeader(lines[i])) break;
      picked.push(lines[i]);
    }
    if (picked.length > 0) return picked;
  }

  // Otherwise slice proportionally from the poem without modifying words
  const poeticLines = lines.filter((l) => !isAnyHeader(l));
  if (poeticLines.length === 0) return lines.slice(0, 4);
  if (sectionKind === 'intro') return poeticLines.slice(0, 2);
  if (sectionKind === 'outro') return poeticLines.slice(Math.max(0, poeticLines.length - 2));
  if (sectionKind === 'chorus') {
    const mid = Math.floor(poeticLines.length / 2);
    return poeticLines.slice(mid, mid + 4);
  }
  return poeticLines.slice(0, 4);
}

async function decodeWaveformPeaks(arrayBuffer: ArrayBuffer, barCount = 56): Promise<number[]> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return Array.from({ length: barCount }, (_, i) => 0.28 + Math.abs(Math.sin(i * 0.45)) * 0.58);
    }
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const ch0 = decoded.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(ch0.length / barCount));
      const rawPeaks: number[] = [];
      let maxPeak = 0.001;
      for (let i = 0; i < barCount; i++) {
        const start = i * blockSize;
        const end = Math.min(ch0.length, start + blockSize);
        let sumSq = 0;
        const step = Math.max(1, Math.floor((end - start) / 180));
        let count = 0;
        for (let j = start; j < end; j += step) {
          const v = ch0[j];
          sumSq += v * v;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        rawPeaks.push(rms);
        if (rms > maxPeak) maxPeak = rms;
      }
      return rawPeaks.map((p) => Math.max(0.14, Math.min(1, p / maxPeak)));
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return Array.from({ length: barCount }, (_, i) => 0.26 + Math.abs(Math.sin(i * 0.42)) * 0.62);
  }
}

export const FinalClipPreviewPlayer: React.FC<FinalClipPreviewPlayerProps> = ({
  studioType,
  studioNameAr,
  subGenre,
  subGenreLabelAr,
  title,
  lyrics,
  zaffaNames,
  dialect,
  voiceLabelAr,
  regionalStyle,
  maqam,
  mood,
  bpm,
  durationSec,
  preferredFormat,
  vocalBalance,
  masteringWarmth,
  activeJob,
  selectedVariant,
  onSelectVariant,
  onJumpToStep,
}) => {
  const [sectionKind, setSectionKind] = useState<ClipSectionKind>('chorus');
  const [loadingClip, setLoadingClip] = useState<boolean>(false);
  const [clipError, setClipError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isBlobUrl, setIsBlobUrl] = useState<boolean>(false);
  const [waveform, setWaveform] = useState<number[]>(() =>
    Array.from({ length: 56 }, (_, i) => 0.2 + Math.abs(Math.sin(i * 0.38)) * 0.55)
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loopClip, setLoopClip] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(18);
  const [volume, setVolume] = useState<number>(0.9);
  const [muted, setMuted] = useState<boolean>(false);
  const [approved, setApproved] = useState<boolean>(false);
  const [loadingExport, setLoadingExport] = useState<boolean>(false);
  const [exportItems, setExportItems] = useState<
    Array<{ kind: string; labelAr: string; availableNow: boolean; downloadUrl?: string; noteAr: string }>
  >([]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeBlobRef = useRef<string | null>(null);

  const selectedConcept = useMemo(
    () => activeJob?.concepts.find((c) => c.variant === selectedVariant) || activeJob?.concepts[0],
    [activeJob, selectedVariant]
  );

  const hasLiveGeneratedTrack = Boolean(selectedConcept?.audioUrl);
  const liveTrackIsTrueSinging = Boolean(
    hasLiveGeneratedTrack && selectedConcept?.canonicalClassification === 'true_melodic_singing'
  );

  const effectiveBpm = selectedConcept?.targetBpm || bpm;
  const effectiveMaqam = selectedConcept?.targetMaqam || maqam;

  const sectionLyrics = useMemo(
    () => extractSectionLyricsPreview(lyrics, sectionKind, studioType, zaffaNames),
    [lyrics, sectionKind, studioType, zaffaNames]
  );

  const studioWorkLabelAr =
    studioType === 'zaffa' ? 'الزفة' : studioType === 'song' ? 'الأغنية' : 'الشيلة';

  const revokeCurrentBlob = useCallback(() => {
    if (activeBlobRef.current) {
      URL.revokeObjectURL(activeBlobRef.current);
      activeBlobRef.current = null;
    }
  }, []);

  const loadPreviewClip = useCallback(
    async (autoPlay = false) => {
      setClipError(null);

      // Pause existing playback cleanly
      if (audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(false);
      }

      // Case A: Genuine Full-Song Sung Audio already exists (true_melodic_singing ONLY)
      if (liveTrackIsTrueSinging && selectedConcept?.audioUrl) {
        setLoadingClip(true);
        try {
          revokeCurrentBlob();
          setAudioUrl(selectedConcept.audioUrl);
          setIsBlobUrl(false);

          const res = await authFetch(selectedConcept.audioUrl);
          if (res.ok) {
            const buf = await res.arrayBuffer();
            const peaks = await decodeWaveformPeaks(buf);
            setWaveform(peaks);
          }

          if (audioRef.current) {
            audioRef.current.load();
            const secMeta = CLIP_SECTIONS.find((s) => s.id === sectionKind);
            const jumpRatio = secMeta?.liveRatioStart ?? 0;
            audioRef.current.onloadedmetadata = () => {
              const dur = audioRef.current?.duration || durationSec;
              setAudioDuration(dur);
              if (audioRef.current && jumpRatio > 0 && Number.isFinite(dur)) {
                audioRef.current.currentTime = Math.min(dur - 2, dur * jumpRatio);
              }
              if (autoPlay && audioRef.current) {
                audioRef.current.play().catch(() => {});
              }
            };
          }
        } catch (err: unknown) {
          setClipError(err instanceof Error ? err.message : 'تعذر تحميل المسار الغنائي الحقيقي.');
        } finally {
          setLoadingClip(false);
        }
        return;
      }

      // Case B: No genuine sung audio exists yet — NEVER substitute synthetic oscillator/instrumental WAVs!
      revokeCurrentBlob();
      setAudioUrl(null);
      setIsBlobUrl(false);
      setCurrentTime(0);
      setAudioDuration(0);
      setLoadingClip(false);
    },
    [
      liveTrackIsTrueSinging,
      selectedConcept?.audioUrl,
      revokeCurrentBlob,
      sectionKind,
      durationSec,
    ]
  );

  // Automatically render/load the real playable clip when entering Step 12 or changing section/variant
  useEffect(() => {
    loadPreviewClip(false);
  }, [loadPreviewClip]);

  // Cleanup Blob URL on unmount
  useEffect(() => {
    return () => {
      revokeCurrentBlob();
    };
  }, [revokeCurrentBlob]);

  // Sync audio element volume & loop
  useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.volume = muted ? 0 : volume;
    audioRef.current.loop = loopClip;
  }, [volume, muted, loopClip]);

  // Fetch export manifest automatically if an activeJob exists
  const loadExportManifest = useCallback(async () => {
    if (!activeJob) {
      setExportItems([]);
      return;
    }
    setLoadingExport(true);
    try {
      const res = await authFetch(
        `/api/production/jobs/${activeJob.jobId}/export?variant=${selectedVariant}`
      );
      const json = await res.json();
      if (res.ok && Array.isArray(json.items)) {
        setExportItems(json.items);
      }
    } catch {
      // ignore
    } finally {
      setLoadingExport(false);
    }
  }, [activeJob, selectedVariant]);

  useEffect(() => {
    loadExportManifest();
  }, [loadExportManifest]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (isPlaying) {
      el.pause();
    } else {
      try {
        await el.play();
      } catch {
        setClipError('تعذر بدء التشغيل التلقائي — اضغط تشغيل مرة أخرى.');
      }
    }
  };

  const handleRestart = () => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    setCurrentTime(0);
    el.play().catch(() => {});
  };

  const handleSeekBarClick = (index: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(audioDuration) || audioDuration <= 0) return;
    const ratio = (index + 0.5) / waveform.length;
    const targetSec = Math.max(0, Math.min(audioDuration, ratio * audioDuration));
    el.currentTime = targetSec;
    setCurrentTime(targetSec);
  };

  const progressRatio = audioDuration > 0 ? Math.min(1, currentTime / audioDuration) : 0;

  return (
    <div className="space-y-5">
      {/* Main Real Playable Clip Preview Studio Card */}
      <div className="rounded-2xl bg-[#10131B] border border-[#D4A853]/35 p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#D4A853]">
                معاينة صوتية فعلية لمقطع من {studioWorkLabelAr}
              </span>
              {liveTrackIsTrueSinging ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-md px-2 py-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  مكتمل — غناء حقيقي (true_melodic_singing)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EFE7D4] bg-[#1B1810] border border-[#D4A853]/35 rounded-md px-2 py-0.5">
                  <Lock className="w-3 h-3 text-[#D4A853]" />
                  لم يتم إنتاج {studioWorkLabelAr} بعد
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#F5F2EB]">
              {title.trim() || subGenreLabelAr || studioNameAr}
            </h3>
            <p className="text-xs text-[#9B968C]">
              {subGenreLabelAr} · مقام {effectiveMaqam} · {effectiveBpm} BPM · التصور {selectedVariant}
              {!liveTrackIsTrueSinging &&
                ' · تم إيقاف النغمات الاصطناعية البديلة؛ لا يُعرض مشغّل الصوت إلا بعد توليد ملف غنائي حقيقي.'}
            </p>
          </div>

          {/* Concept Switcher A / B / C inside Step 12 */}
          <div className="flex items-center gap-1.5 bg-[#0B0D13] border border-[#222634] rounded-lg p-1">
            {(['A', 'B', 'C'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => onSelectVariant(v)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  selectedVariant === v
                    ? 'bg-[#D4A853] text-[#0B0C10]'
                    : 'text-[#A9A295] hover:text-[#F5F2EB]'
                }`}
              >
                التصور {v}
              </button>
            ))}
          </div>
        </div>

        {/* Section Clip Selector (Intro / Verse / Chorus / Outro) */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#A9A295]">
            اختر المقطع الذي تريد معاينته من {studioWorkLabelAr}:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CLIP_SECTIONS.map((sec) => {
              const active = sectionKind === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  disabled={loadingClip}
                  onClick={() => setSectionKind(sec.id)}
                  className={`text-start rounded-xl px-3.5 py-2.5 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1A170F] border-[#D4A853] text-[#F5F2EB]'
                      : 'bg-[#0B0D13] border-[#222634] text-[#A9A295] hover:border-[#343B50]'
                  }`}
                >
                  <div className="text-xs font-bold">{sec.labelAr}</div>
                  <div className="text-[11px] text-[#8A8F9E] mt-0.5 truncate">{sec.descAr}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Real Sung Audio Player ONLY — Never plays synthetic oscillators/beeps when unproduced */}
        {!liveTrackIsTrueSinging ? (
          <div className="rounded-xl bg-[#16130C] border border-[#D4A853]/35 p-5 space-y-2">
            <p className="text-sm font-extrabold text-[#F5DFAA]">
              لم يتم إنتاج الأغنية بعد. يرجى التحقق من تفعيل محرك الغناء.
            </p>
            <p className="text-xs text-[#D5C9AA] leading-relaxed">
              لن يتم تشغيل نغمات اصطناعية أو موسيقى إلكترونية كبديل عن الغناء الحقيقي. بعد تفعيل محرك الغناء الفعلي وإنتاج العمل، سيظهر هنا مشغّل الصوت مع مدة التسجيل الفعلية وإمكانية الاستماع المتكرر.
            </p>
          </div>
        ) : (
        <div className="rounded-xl bg-[#0A0C12] border border-[#1F2432] p-4 space-y-4">
          <audio
            ref={audioRef}
            src={audioUrl || undefined}
            preload="auto"
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 0) setAudioDuration(dur);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          />

          {/* Decoded Real Waveform Scrubber */}
          <div className="space-y-2">
            <div
              className="h-20 flex items-end gap-[3px] px-1 select-none"
              role="slider"
              aria-label="شريط الموجة الصوتية للمعاينة"
              aria-valuemin={0}
              aria-valuemax={Math.round(audioDuration)}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
            >
              {waveform.map((amp, idx) => {
                const barProgress = (idx + 0.5) / waveform.length;
                const played = barProgress <= progressRatio;
                const heightPct = Math.max(14, Math.round(amp * 100));
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={loadingClip || !audioUrl}
                    onClick={() => handleSeekBarClick(idx)}
                    title={`الانتقال إلى ${formatTime(barProgress * audioDuration)}`}
                    className="flex-1 h-full flex items-end cursor-pointer group focus:outline-none"
                  >
                    <span
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-sm transition-colors ${
                        loadingClip
                          ? 'bg-[#262B3A] animate-pulse'
                          : played
                          ? 'bg-[#D4A853]'
                          : 'bg-[#2B3144] group-hover:bg-[#7A6536]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#8E93A2] px-1">
              <span>{formatTime(currentTime)}</span>
              <span>
                {loadingClip
                  ? 'جارٍ تحميل الملف الغنائي...'
                  : `${CLIP_SECTIONS.find((s) => s.id === sectionKind)?.labelAr} · مدة التسجيل الفعلية`}
              </span>
              <span>{formatTime(audioDuration)}</span>
            </div>
          </div>

          {/* Transport Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1A1F2B]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loadingClip || !audioUrl}
                onClick={togglePlay}
                className="px-5 py-2.5 rounded-xl bg-[#D4A853] hover:bg-[#E2BA66] text-[#0B0C10] text-xs font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>
                  {loadingClip
                    ? 'جارٍ التجهيز...'
                    : isPlaying
                    ? 'إيقاف مؤقت'
                    : `تشغيل معاينة ${CLIP_SECTIONS.find((s) => s.id === sectionKind)?.labelAr}`}
                </span>
              </button>

              <button
                type="button"
                disabled={loadingClip || !audioUrl}
                onClick={handleRestart}
                title="إعادة تشغيل المقطع من البداية"
                className="p-2.5 rounded-xl bg-[#151924] hover:bg-[#1E2434] border border-[#262C3C] text-[#D6D2C8] cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setLoopClip((l) => !l)}
                title="تكرار المقطع"
                className={`p-2.5 rounded-xl border cursor-pointer transition-colors ${
                  loopClip
                    ? 'bg-[#1D1A12] border-[#D4A853] text-[#D4A853]'
                    : 'bg-[#151924] border-[#262C3C] text-[#8E93A2] hover:text-[#F5F2EB]'
                }`}
              >
                <Repeat className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={loadingClip}
                onClick={() => loadPreviewClip(true)}
                title="إعادة تحميل الملف الصوتي"
                className="p-2.5 rounded-xl bg-[#151924] hover:bg-[#1E2434] border border-[#262C3C] text-[#D6D2C8] cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className={`w-4 h-4 ${loadingClip ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="text-[#A9A295] hover:text-[#F5F2EB] cursor-pointer"
                  aria-label="كتم الصوت"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    setMuted(false);
                    setVolume(Number(e.target.value));
                  }}
                  className="w-20 accent-[#D4A853]"
                />
              </div>

              {audioUrl && (
                <a
                  href={audioUrl}
                  download={`sheelati-${studioType}-${sectionKind}-${selectedVariant}.${
                    isBlobUrl ? 'wav' : preferredFormat
                  }`}
                  className="px-3.5 py-2 rounded-lg bg-[#161B26] hover:bg-[#202636] border border-[#293044] text-xs font-semibold text-[#F5F2EB] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#D4A853]" />
                  <span>تنزيل الملف الغنائي</span>
                </a>
              )}
            </div>
          </div>

          {clipError && (
            <div className="rounded-lg bg-red-950/25 border border-red-500/30 px-3 py-2 text-xs text-red-200">
              {clipError}
            </div>
          )}
        </div>
        )}

        {/* Synchronized Lyrics of the Auditioned Section */}
        <div className="rounded-xl bg-[#0B0D13] border border-[#1E2230] p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#D4A853]">
              كلمات مقطع «{CLIP_SECTIONS.find((s) => s.id === sectionKind)?.labelAr}» المتزامنة مع المعاينة
            </span>
            <button
              type="button"
              onClick={() => onJumpToStep(2)}
              className="text-[11px] text-[#9B968C] hover:text-[#F5F2EB] underline cursor-pointer"
            >
              تعديل الكلمات في الخطوة ٢
            </button>
          </div>

          {studioType === 'zaffa' &&
            (zaffaNames?.groomName || zaffaNames?.brideName || zaffaNames?.familyName) && (
              <div className="text-xs text-[#EFE7D4] bg-[#17150F] border border-[#D4A853]/30 rounded-lg px-3 py-1.5">
                أسماء الزفة المعتمدة:{' '}
                {[
                  zaffaNames?.groomName ? `العريس: ${zaffaNames.groomName}` : '',
                  zaffaNames?.brideName ? `العروس: ${zaffaNames.brideName}` : '',
                  zaffaNames?.familyName ? `العائلة: ${zaffaNames.familyName}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}

          <div className="space-y-1 text-sm leading-relaxed text-[#EFECE4] pt-1">
            {sectionLyrics.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>
        </div>
      </div>

      {/* Final Approval Card & Project Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-[#10131B] border border-[#222634] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[#F5F2EB]">ملخص الاعتماد النهائي</h4>
            <button
              type="button"
              onClick={() => onJumpToStep(11)}
              className="text-xs text-[#D4A853] hover:underline cursor-pointer"
            >
              العودة للتحرير (الخطوة ١١)
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-[#CFCBC2]">
            <div className="rounded-lg bg-[#0B0D13] border border-[#1E222F] p-2.5">
              <span className="text-[#8A8F9E] block text-[11px]">الاستوديو والتخصص</span>
              <strong className="text-[#F5F2EB]">{subGenreLabelAr || studioNameAr}</strong>
            </div>
            <div className="rounded-lg bg-[#0B0D13] border border-[#1E222F] p-2.5">
              <span className="text-[#8A8F9E] block text-[11px]">الصوت واللهجة</span>
              <strong className="text-[#F5F2EB]">
                {voiceLabelAr} · {dialect}
              </strong>
            </div>
            <div className="rounded-lg bg-[#0B0D13] border border-[#1E222F] p-2.5">
              <span className="text-[#8A8F9E] block text-[11px]">المقام والسرعة</span>
              <strong className="text-[#F5F2EB] font-mono tabular-nums">
                {effectiveMaqam} · {effectiveBpm} BPM
              </strong>
            </div>
            <div className="rounded-lg bg-[#0B0D13] border border-[#1E222F] p-2.5">
              <span className="text-[#8A8F9E] block text-[11px]">توازن الصوت والدفء</span>
              <strong className="text-[#F5F2EB] font-mono tabular-nums">
                {vocalBalance}% · {masteringWarmth}%
              </strong>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setApproved(true);
              loadExportManifest();
            }}
            className={`w-full py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              approved
                ? 'bg-emerald-600 text-white'
                : 'bg-[#D4A853] hover:bg-[#E1BA68] text-[#0B0C10]'
            }`}
          >
            {approved ? <CheckCircle2 className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            <span>
              {approved
                ? `تم اعتماد النسخة ${selectedVariant} النهائية من ${studioWorkLabelAr}`
                : `اعتماد النسخة ${selectedVariant} وتجهيز حزم التصدير`}
            </span>
          </button>
        </div>

        {/* Final Export Manifest */}
        <div className="rounded-xl bg-[#10131B] border border-[#222634] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[#F5F2EB]">حزم التصدير النهائي</h4>
            {activeJob && (
              <button
                type="button"
                disabled={loadingExport}
                onClick={loadExportManifest}
                className="text-xs text-[#9B968C] hover:text-[#F5F2EB] inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingExport ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            )}
          </div>

          {exportItems.length > 0 ? (
            <div className="space-y-2">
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
                    <span className="text-[11px] text-[#8A8F9E] whitespace-nowrap">
                      بانتظار التفعيل
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg bg-[#0B0D13] border border-[#1E222F] p-4 text-xs text-[#9B968C] space-y-2">
              <p>
                مقطع المعاينة الصوتية جاهز للتشغيل والتنزيل أعلاه بصيغة WAV استوديوية.
              </p>
              <p>
                لتصدير العمل الغنائي الكامل (WAV / MP3 / Instrumental / Stems)، أنشئ مهمة التوليد في{' '}
                <button
                  type="button"
                  onClick={() => onJumpToStep(8)}
                  className="text-[#D4A853] underline cursor-pointer"
                >
                  الخطوة ٨
                </button>{' '}
                بعد تفعيل مزود الغناء الحقيقي.
              </p>
            </div>
          )}
        </div>
      </div>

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
