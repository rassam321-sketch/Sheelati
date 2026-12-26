import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Pause, Play, ShieldCheck, User, Users, Volume2 } from 'lucide-react';
import { StudioType } from './VocalLyricsMelodyEditor';

export interface VoiceLibraryItem {
  voiceId: string;
  displayNameAr: string;
  displayNameEn: string;
  descriptionAr: string;
  gender: 'male' | 'female' | 'ensemble';
  ageGroup: 'youthful' | 'mature' | 'all_ages';
  ageGroupLabelAr: string;
  performanceTags: string[];
  suitableStudios: Array<'shayla' | 'song' | 'zaffa'>;
  voiceCategoryLabelAr: string;
  vocalRangeLabelAr: string;
  supportedProviders: string[];
  preservesIdentityAcrossSections: boolean;
  isRealArtistImpersonation: false;
  licensingNoteAr: string;
  sampleLineAr: string;
}

interface VoiceLibrarySelectorProps {
  voices: VoiceLibraryItem[];
  selectedVoiceId: string;
  onSelectVoice: (voiceId: string) => void;
  femaleVoicesEligible: boolean;
  activeProviderId: string;
  studioType?: StudioType;
  maqam?: string;
  bpm?: number;
  regionalStyle?: string;
}

const TAG_FILTERS: Array<{ id: string; labelAr: string }> = [
  { id: 'all', labelAr: 'الكل' },
  { id: 'najdi', labelAr: 'نجدي' },
  { id: 'hijazi', labelAr: 'حجازي' },
  { id: 'janoubi', labelAr: 'جنوبي' },
  { id: 'khaleeji', labelAr: 'خليجي' },
  { id: 'tarab', labelAr: 'طربي' },
  { id: 'inshadi', labelAr: 'إنشادي' },
  { id: 'energetic', labelAr: 'حماسي' },
  { id: 'romantic_calm', labelAr: 'هادئ ورومانسي' },
  { id: 'zaffa', labelAr: 'زفات' },
];

export const VoiceLibrarySelector: React.FC<VoiceLibrarySelectorProps> = ({
  voices,
  selectedVoiceId,
  onSelectVoice,
  femaleVoicesEligible,
  activeProviderId,
  studioType = 'shayla',
  maqam = 'bayati',
  bpm = 100,
  regionalStyle = 'najdi',
}) => {
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female' | 'ensemble'>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [loadingVoiceId, setLoadingVoiceId] = useState<string | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [auditionError, setAuditionError] = useState<string | null>(null);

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

  const stopAudition = () => {
    abortRef.current?.abort();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingVoiceId(null);
    setLoadingVoiceId(null);
    setProgress(0);
  };

  const handleAuditionVoice = async (
    e: React.MouseEvent,
    voice: VoiceLibraryItem
  ) => {
    e.stopPropagation();
    setAuditionError(null);

    if (playingVoiceId === voice.voiceId) {
      stopAudition();
      return;
    }

    stopAudition();
    const cacheKey = `${voice.voiceId}|${studioType}|${maqam}|${regionalStyle}`;

    try {
      let url = cacheRef.current.get(cacheKey);
      if (!url) {
        setLoadingVoiceId(voice.voiceId);
        const controller = new AbortController();
        abortRef.current = controller;
        const res = await fetch('/api/production/preview-clip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            previewMode: 'voice_audition',
            studioType,
            voiceProfileId: voice.voiceId,
            voiceGender: voice.gender,
            voiceAgeGroup: voice.ageGroup,
            maqam,
            bpm: Math.max(76, Math.min(126, bpm)),
            regionalStyle,
            durationSec: 7,
          }),
        });
        if (!res.ok) {
          throw new Error('تعذر تحميل معاينة الطبقة الصوتية.');
        }
        const blob = await res.blob();
        url = URL.createObjectURL(blob);
        cacheRef.current.set(cacheKey, url);
      }

      setLoadingVoiceId(null);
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
        setPlayingVoiceId(null);
        setProgress(0);
      };
      el.onerror = () => {
        setPlayingVoiceId(null);
        setLoadingVoiceId(null);
        setAuditionError('تعذر تشغيل المعاينة الصوتية في المتصفح.');
      };
      await el.play();
      setPlayingVoiceId(voice.voiceId);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setLoadingVoiceId(null);
      setPlayingVoiceId(null);
      setAuditionError(
        err instanceof Error ? err.message : 'تعذر تشغيل المعاينة الصوتية.'
      );
    }
  };

  const filtered = useMemo(() => {
    return voices.filter((v) => {
      if (genderFilter !== 'all' && v.gender !== genderFilter) return false;
      if (tagFilter !== 'all' && !v.performanceTags.includes(tagFilter)) return false;
      return true;
    });
  }, [voices, genderFilter, tagFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#10131B] border border-[#222634]">
          {[
            { id: 'all', label: 'جميع الأصوات' },
            { id: 'male', label: 'أصوات رجالية' },
            ...(femaleVoicesEligible ? [{ id: 'female', label: 'أصوات نسائية' }] : []),
            { id: 'ensemble', label: 'كورال وردّات' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGenderFilter(tab.id as 'all' | 'male' | 'female' | 'ensemble')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                genderFilter === tab.id
                  ? 'bg-[#D4A853] text-[#0B0C10]'
                  : 'text-[#A9A295] hover:text-[#F5F2EB]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs text-[#9B968C]">
          <ShieldCheck className="w-4 h-4 text-[#D4A853]" />
          <span>أصوات أصلية مرخّصة مع معاينة مرجعية فورية للطبقة والأسلوب</span>
        </div>
      </div>

      {/* Performance Style Filter */}
      <div className="flex flex-wrap items-center gap-1.5">
        {TAG_FILTERS.map((tag) => (
          <button
            key={tag.id}
            type="button"
            onClick={() => setTagFilter(tag.id)}
            className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap border ${
              tagFilter === tag.id
                ? 'bg-[#1D1B14] border-[#D4A853]/60 text-[#D4A853] font-semibold'
                : 'bg-[#0F1219] border-[#212533] text-[#9B968C] hover:text-[#F5F2EB]'
            }`}
          >
            {tag.labelAr}
          </button>
        ))}
      </div>

      {auditionError && (
        <div className="rounded-lg bg-red-950/30 border border-red-500/30 px-3 py-2 text-xs text-red-200">
          {auditionError}
        </div>
      )}

      {/* Voices Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((voice) => {
          const isSelected = voice.voiceId === selectedVoiceId;
          const isPlaying = playingVoiceId === voice.voiceId;
          const isLoading = loadingVoiceId === voice.voiceId;
          const supportedByProvider = voice.supportedProviders.includes(activeProviderId);
          return (
            <div
              key={voice.voiceId}
              role="button"
              tabIndex={0}
              onClick={() => onSelectVoice(voice.voiceId)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectVoice(voice.voiceId);
                }
              }}
              className={`text-start rounded-xl p-4 border transition-colors cursor-pointer space-y-2.5 ${
                isSelected
                  ? 'bg-[#17150F] border-[#D4A853] ring-1 ring-[#D4A853]/40'
                  : 'bg-[#10131B] border-[#222634] hover:border-[#343B50]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#1A1E2A] flex items-center justify-center shrink-0 text-[#D4A853]">
                    {voice.gender === 'ensemble' ? (
                      <Users className="w-4 h-4" />
                    ) : (
                      <User className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#F5F2EB] truncate">{voice.displayNameAr}</p>
                    <p className="text-[11px] text-[#8E93A2]">
                      {voice.ageGroupLabelAr} · {voice.vocalRangeLabelAr}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handleAuditionVoice(e, voice)}
                    aria-label={isPlaying ? 'إيقاف المعاينة' : 'استماع للطبقة الصوتية'}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                      isPlaying
                        ? 'bg-[#D4A853] text-[#0B0C10] border-[#D4A853]'
                        : 'bg-[#161A26] hover:bg-[#1F2536] text-[#EAE5DA] border-[#2A3042]'
                    }`}
                  >
                    {isLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isLoading ? 'تحميل...' : isPlaying ? 'إيقاف' : 'معاينة النبرة'}</span>
                  </button>

                  {isSelected && (
                    <span className="w-6 h-6 rounded-full bg-[#D4A853] text-[#0B0C10] flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#B6B0A3]">{voice.descriptionAr}</p>

              {/* Inline Audition Progress Bar when playing */}
              {isPlaying && (
                <div className="rounded-lg bg-[#0B0D13] border border-[#D4A853]/30 px-3 py-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#D4A853]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>معاينة مرجعية للطبقة والأسلوب · صفر تكلفة</span>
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

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#8A8F9E] pt-1 border-t border-[#1D212D]">
                <span>{voice.voiceCategoryLabelAr}</span>
                {voice.preservesIdentityAcrossSections && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#D4A853]">يحفظ هوية الصوت بين المقاطع (Lyria 4)</span>
                  </>
                )}
                {!supportedByProvider && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-400">يتطلب مزود غناء حقيقي</span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-xl border border-[#222634] bg-[#10131B] p-6 text-center text-xs text-[#9B968C]">
          لا توجد أصوات مطابقة للتصفية الحالية. جرّب اختيار «الكل» لعرض جميع الأصوات المناسبة لهذا الاستوديو.
        </div>
      )}
    </div>
  );
};
