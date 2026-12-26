import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Pause, Play, Volume2 } from 'lucide-react';
import { StudioType } from './VocalLyricsMelodyEditor';

export interface MaqamOptionItem {
  id: string;
  labelAr: string;
  feelAr: string;
}

interface MaqamTempoAuditionPanelProps {
  maqams: MaqamOptionItem[];
  selectedMaqam: string;
  onSelectMaqam: (maqamId: string) => void;
  bpm: number;
  onChangeBpm: (bpm: number) => void;
  studioType: StudioType;
  regionalStyle: string;
}

const TEMPO_PRESETS = [
  { bpm: 78, labelAr: '٧٨ · هادئ / زفة دخول' },
  { bpm: 98, labelAr: '٩٨ · خليجي متوازن' },
  { bpm: 118, labelAr: '١١٨ · حماسي إيقاعي' },
  { bpm: 134, labelAr: '١٣٤ · عرضة سريعة' },
];

export const MaqamTempoAuditionPanel: React.FC<MaqamTempoAuditionPanelProps> = ({
  maqams,
  selectedMaqam,
  onSelectMaqam,
  bpm,
  onChangeBpm,
  studioType,
  regionalStyle,
}) => {
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cacheRef = useRef<Map<string, string>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, []);

  const stopAudio = () => {
    abortRef.current?.abort();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingKey(null);
    setLoadingKey(null);
    setProgress(0);
  };

  const playMaqamPreview = async (maqamId: string, targetBpm: number, keyTag: string) => {
    setErrorMsg(null);
    if (playingKey === keyTag) {
      stopAudio();
      return;
    }

    stopAudio();
    const roundedBpm = Math.round(targetBpm);
    const cacheKey = `${maqamId}|${roundedBpm}|${studioType}|${regionalStyle}`;

    try {
      let url = cacheRef.current.get(cacheKey);
      if (!url) {
        setLoadingKey(keyTag);
        const controller = new AbortController();
        abortRef.current = controller;
        const res = await fetch('/api/production/preview-clip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            previewMode: 'maqam_audition',
            studioType,
            maqam: maqamId,
            bpm: roundedBpm,
            regionalStyle,
            durationSec: 7,
          }),
        });
        if (!res.ok) {
          throw new Error('تعذر توليد معاينة المقام والإيقاع.');
        }
        const blob = await res.blob();
        url = URL.createObjectURL(blob);
        cacheRef.current.set(cacheKey, url);
      }

      setLoadingKey(null);
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const el = audioRef.current;
      el.src = url;
      el.currentTime = 0;
      el.ontimeupdate = () => {
        if (el.duration && Number.isFinite(el.duration)) {
          setProgress(Math.min(100, (el.currentTime / el.duration) * 100));
        }
      };
      el.onended = () => {
        setPlayingKey(null);
        setProgress(0);
      };
      el.onerror = () => {
        setPlayingKey(null);
        setLoadingKey(null);
        setErrorMsg('تعذر تشغيل معاينة المقام في المتصفح.');
      };
      await el.play();
      setPlayingKey(keyTag);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setLoadingKey(null);
      setPlayingKey(null);
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تشغيل معاينة المقام.');
    }
  };

  const activeMaqamLabel =
    maqams.find((m) => m.id === selectedMaqam)?.labelAr || selectedMaqam;
  const liveComboKey = `combo_${selectedMaqam}_${Math.round(bpm)}`;
  const isComboPlaying = playingKey === liveComboKey;
  const isComboLoading = loadingKey === liveComboKey;

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="rounded-lg bg-red-950/30 border border-red-500/30 px-3 py-2 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Maqam Grid with Instant Audition Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {maqams.map((mq) => {
          const isSelected = selectedMaqam === mq.id;
          const cardKey = `maqam_${mq.id}`;
          const isPlaying = playingKey === cardKey;
          const isLoading = loadingKey === cardKey;

          return (
            <div
              key={mq.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectMaqam(mq.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectMaqam(mq.id);
                }
              }}
              className={`text-start rounded-xl p-4 border transition-colors cursor-pointer space-y-2.5 ${
                isSelected
                  ? 'bg-[#17150F] border-[#D4A853] ring-1 ring-[#D4A853]/30'
                  : 'bg-[#12151E] border-[#222634] hover:border-[#343B50]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#F5F2EB] flex items-center gap-1.5">
                    <span>مقام {mq.labelAr}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#D4A853]" />}
                  </p>
                  <p className="text-xs text-[#9B968C] mt-1">{mq.feelAr}</p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectMaqam(mq.id);
                    playMaqamPreview(mq.id, bpm, cardKey);
                  }}
                  aria-label={`استماع لمقام ${mq.labelAr}`}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    isPlaying
                      ? 'bg-[#D4A853] text-[#0B0C10] border-[#D4A853]'
                      : 'bg-[#171B27] hover:bg-[#212738] text-[#EAE5DA] border-[#2B3144]'
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>{isLoading ? 'تحميل...' : isPlaying ? 'إيقاف' : 'جرّب'}</span>
                </button>
              </div>

              {isPlaying && (
                <div className="h-1 w-full rounded-full bg-[#1C2130] overflow-hidden">
                  <div
                    className="h-full bg-[#D4A853] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* BPM Tempo Slider + Live Maqam & Tempo Audition Strip */}
      <div className="rounded-xl bg-[#12151E] border border-[#222634] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold text-[#F5F2EB]">سرعة الإيقاع (BPM)</span>
            <p className="text-[11px] text-[#8E93A2] mt-0.5">
              عدّل السرعة ثم استمع فوراً لانسجام مقام {activeMaqamLabel} مع الإيقاع
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-base font-extrabold tabular-nums text-[#D4A853]">
              {bpm} BPM
            </span>
            <button
              type="button"
              onClick={() => playMaqamPreview(selectedMaqam, bpm, liveComboKey)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                isComboPlaying
                  ? 'bg-[#D4A853] text-[#0B0C10]'
                  : 'bg-[#1A1F2D] hover:bg-[#242B3E] text-[#F5F2EB] border border-[#2E364B]'
              }`}
            >
              {isComboLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isComboPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#D4A853]" />
              )}
              <span>
                {isComboLoading
                  ? 'جارٍ توليد المعاينة...'
                  : isComboPlaying
                  ? 'إيقاف المعاينة'
                  : `استمع الآن (${activeMaqamLabel} · ${bpm} BPM)`}
              </span>
            </button>
          </div>
        </div>

        <input
          type="range"
          min={68}
          max={148}
          value={bpm}
          onChange={(e) => {
            onChangeBpm(Number(e.target.value));
            if (isComboPlaying) stopAudio();
          }}
          className="w-full accent-[#D4A853] cursor-pointer"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          {TEMPO_PRESETS.map((preset) => (
            <button
              key={preset.bpm}
              type="button"
              onClick={() => {
                onChangeBpm(preset.bpm);
                if (playingKey) stopAudio();
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono tabular-nums border transition-colors cursor-pointer ${
                Math.abs(bpm - preset.bpm) <= 3
                  ? 'bg-[#1D1B14] border-[#D4A853]/70 text-[#D4A853] font-bold'
                  : 'bg-[#0C0F16] border-[#1E2331] text-[#9B968C] hover:text-[#F5F2EB]'
              }`}
            >
              {preset.labelAr}
            </button>
          ))}
        </div>

        {isComboPlaying && (
          <div className="rounded-lg bg-[#0B0D13] border border-[#D4A853]/35 px-3.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#D4A853]">
              <span>
                معاينة حية لمقام {activeMaqamLabel} بسرعة {bpm} BPM (وضع آمن بلا تكلفة مدفوعة)
              </span>
              <span className="font-mono tabular-nums">{Math.round(progress)}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#1C2130] overflow-hidden">
              <div
                className="h-full bg-[#D4A853] transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
