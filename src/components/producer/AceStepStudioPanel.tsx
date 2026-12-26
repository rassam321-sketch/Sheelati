import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Headphones,
  Loader2,
  Music2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../../lib/authFetch';
import { saveAceStepJobBundleToFirestore } from '../../services/firestoreService';

export interface AceStepHealthClient {
  providerId: 'ace_step_1_5';
  displayName: string;
  displayNameAr: string;
  modelVersion: string;
  enabled: boolean;
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'disconnected' | 'disabled' | 'locked_paid_gate';
  statusLabelAr: string;
  endpointMasked: string;
  officialRepoUrl: string;
  license: string;
  latencyMs?: number;
  loadedModels?: string[];
  estimatedOperatingCostNoteAr: string;
  remediationAr?: string;
  checkedAt: string;
  errorDetail?: string;
}

export interface AceStepPreviewClient {
  previewId: string;
  slot: 1 | 2 | 3;
  variant: 'A' | 'B' | 'C';
  status: 'QUEUED' | 'SUBMITTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  seed: number;
  providerTaskId?: string;
  providerProgressPercent?: number;
  assetId?: string;
  audioUrl?: string;
  mimeType?: 'audio/mpeg' | 'audio/wav';
  extension?: 'mp3' | 'wav';
  byteSize?: number;
  durationSec?: number;
  sha256?: string;
  isRealAudioVerified: boolean;
  listeningOnly: true;
  postProcessingReport?: {
    applied: boolean;
    processor: 'ffmpeg' | 'none';
    operationsApplied: string[];
    operationsSkipped: string[];
    outputFormat: string;
  };
  startedAt?: string;
  completedAt?: string;
  generationDurationMs?: number;
  errorCode?: string;
  errorMessage?: string;
}

export interface AceStepJobClient {
  jobId: string;
  ownerId: string;
  musicRequestId: string;
  providerId: 'ace_step_1_5';
  providerDisplayNameAr: string;
  modelVersion: string;
  status: 'QUEUED' | 'SUBMITTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  title: string;
  lyrics: string;
  style: string;
  productionType: string;
  vocalSettings: {
    voiceGender: 'male_licensed' | 'female_licensed';
    vocalPower: string;
    singingStyle: string;
    dialect: string;
  };
  musicSettings: {
    bpm: number;
    maqam: string;
    energyLevel: string;
    arrangementStyle: string;
    instruments: string[];
    durationSec: number;
    audioFormat: 'mp3' | 'wav';
  };
  engineeredPrompt: {
    captionEn: string;
    formattedLyricsAr: string;
    summaryAr: string;
    lyricsPreservedVerbatim: boolean;
  };
  previews: AceStepPreviewClient[];
  audioUrls: string[];
  providerProgressPercent?: number;
  queuePosition?: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  totalDurationMs?: number;
  errorCode?: string;
  errorMessage?: string;
}

interface AceStepStudioPanelProps {
  isSignedIn: boolean;
  userUid?: string;
  initialTitle?: string;
  initialLyrics?: string;
  initialDialect?: string;
  initialBpm?: number;
  musicRequestId?: string | null;
  health: AceStepHealthClient | null;
  onRefreshHealth: () => Promise<void>;
  onRequireSignIn: () => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const PRODUCTION_TYPES = [
  { id: 'shayla', labelAr: 'شيلة' },
  { id: 'song', labelAr: 'أغنية' },
  { id: 'zaffa', labelAr: 'زفة' },
  { id: 'shayla_praise', labelAr: 'شيلة مدح' },
  { id: 'shayla_national', labelAr: 'شيلة وطنية' },
  { id: 'shayla_wedding', labelAr: 'شيلة أفراح' },
] as const;

const REGIONAL_STYLES = [
  { id: 'yanbuawi', labelAr: 'ينبعاوي' },
  { id: 'hijazi', labelAr: 'حجازي' },
  { id: 'najdi', labelAr: 'نجدي' },
  { id: 'janoubi', labelAr: 'جنوبي' },
  { id: 'samri', labelAr: 'سامري' },
  { id: 'ardah', labelAr: 'عرضة' },
  { id: 'khaleeji_modern', labelAr: 'خليجي حديث' },
  { id: 'folk_traditional', labelAr: 'شعبي تقليدي' },
] as const;

const MAQAMS = [
  { id: 'Bayati', labelAr: 'بيات' },
  { id: 'Hijaz', labelAr: 'حجاز' },
  { id: 'Rast', labelAr: 'راست' },
  { id: 'Nahawand', labelAr: 'نهاوند' },
  { id: 'Kurd', labelAr: 'كرد' },
  { id: 'Saba', labelAr: 'صبا' },
  { id: 'Ajam', labelAr: 'عجم' },
  { id: 'Sika', labelAr: 'سيكاه' },
] as const;

const ENERGY_LEVELS = [
  { id: 'calm', labelAr: 'هادئ' },
  { id: 'balanced', labelAr: 'متوازن' },
  { id: 'energetic', labelAr: 'حماسي' },
  { id: 'high_energy', labelAr: 'مرتفع جداً' },
] as const;

const VOCAL_POWERS = [
  { id: 'soft_intimate', labelAr: 'ناعم ودافئ' },
  { id: 'medium_clear', labelAr: 'واضح ومتوسط' },
  { id: 'strong_resonant', labelAr: 'قوي ورنان' },
  { id: 'booming_anthemic', labelAr: 'جهوري حماسي' },
] as const;

const SINGING_STYLES = [
  { id: 'solo_lead', labelAr: 'أداء منفرد' },
  { id: 'lead_with_raddat', labelAr: 'مغني رئيسي مع ردات كورال' },
  { id: 'group_chorus', labelAr: 'كورال جماعي' },
  { id: 'heritage_chant', labelAr: 'إنشاد تراثي أصيل' },
  { id: 'tarab_expressive', labelAr: 'طربي معبّر' },
] as const;

const ARRANGEMENTS = [
  { id: 'percussion_daf_only', labelAr: 'إيقاع ودفوف فقط' },
  { id: 'ardah_drums_heritage', labelAr: 'طبول العرضة التراثية' },
  { id: 'yanbuawi_simsimiyya_folk', labelAr: 'ينبعاوي بالسمسمية والدفوف' },
  { id: 'samri_traditional', labelAr: 'توزيع سامري تراثي' },
  { id: 'khaleeji_modern_full', labelAr: 'خليجي حديث متكامل' },
  { id: 'oud_nay_acoustic', labelAr: 'عود وناي شرقي هادئ' },
] as const;

const INSTRUMENTS = [
  'عود',
  'قانون',
  'سمسمية',
  'ربابة',
  'ناي',
  'دف',
  'طار',
  'طبول',
  'زير',
  'مرواس',
  'تصفيق',
  'كمنجات',
  'بيس',
  'مزمار',
];

const STATUS_BADGE_AR: Record<AceStepJobClient['status'], { label: string; cls: string }> = {
  QUEUED: { label: 'في قائمة الانتظار (QUEUED)', cls: 'border-amber-400/40 bg-amber-950/30 text-amber-200' },
  SUBMITTED: { label: 'تم الإرسال للمحرك (SUBMITTED)', cls: 'border-sky-400/40 bg-sky-950/30 text-sky-200' },
  PROCESSING: { label: 'جاري توليد الغناء الحقيقي (PROCESSING)', cls: 'border-[#D4A853]/50 bg-[#1B170E] text-[#F5DFAA]' },
  COMPLETED: { label: 'مكتمل — صوت حقيقي مُتحقَّق منه', cls: 'border-emerald-500/45 bg-emerald-950/30 text-emerald-200' },
  FAILED: { label: 'فشل التوليد (FAILED)', cls: 'border-red-500/45 bg-red-950/30 text-red-200' },
  CANCELLED: { label: 'ملغى (CANCELLED)', cls: 'border-[#3A4052] bg-[#141722] text-[#A9A295]' },
};

const ListeningOnlyPreviewAudio: React.FC<{
  preview: AceStepPreviewClient;
}> = ({ preview }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;

    if (!preview.audioUrl || !preview.isRealAudioVerified) {
      setBlobUrl(null);
      return;
    }

    (async () => {
      setLoadingAudio(true);
      setAudioErr(null);
      try {
        const resp = await authFetch(preview.audioUrl!);
        if (!resp.ok) {
          throw new Error(`تعذر تحميل المعاينة (HTTP ${resp.status})`);
        }
        const blob = await resp.blob();
        createdUrl = URL.createObjectURL(blob);
        if (!cancelled) setBlobUrl(createdUrl);
      } catch (err) {
        if (!cancelled) {
          setAudioErr(err instanceof Error ? err.message : 'تعذر تشغيل المعاينة الصوتية.');
        }
      } finally {
        if (!cancelled) setLoadingAudio(false);
      }
    })();

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [preview.audioUrl, preview.isRealAudioVerified]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  if (loadingAudio) {
    return (
      <div className="flex items-center gap-2 text-xs text-[#A9A295] py-2">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4A853]" />
        <span>جارٍ تجهيز البث الصوتي الآمن...</span>
      </div>
    );
  }

  if (audioErr) {
    return <p className="text-xs text-red-300">{audioErr}</p>;
  }

  if (!blobUrl) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={togglePlay}
          className="w-10 h-10 rounded-xl bg-[#D4A853] hover:bg-[#E5C17A] text-[#0B0C10] flex items-center justify-center shrink-0 cursor-pointer"
          aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل المعاينة'}
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
        <audio
          ref={audioRef}
          src={blobUrl}
          controls
          controlsList="nodownload noplaybackrate"
          onContextMenu={(e) => e.preventDefault()}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          className="w-full h-9 accent-[#D4A853]"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E93A3]">
        <span>معاينة للاستماع فقط — التحميل النهائي المجاني غير متاح للمعاينات</span>
        <span className="font-mono tabular-nums">
          {preview.extension?.toUpperCase()} · {preview.byteSize ? `${Math.round(preview.byteSize / 1024)} KB` : ''}
        </span>
      </div>
    </div>
  );
};

export const AceStepStudioPanel: React.FC<AceStepStudioPanelProps> = ({
  isSignedIn,
  userUid,
  initialTitle,
  initialLyrics,
  initialDialect,
  initialBpm,
  musicRequestId,
  health,
  onRefreshHealth,
  onRequireSignIn,
  onNotify,
}) => {
  const [title, setTitle] = useState(initialTitle || 'شيلة جديدة عبر ACE-Step 1.5');
  const [productionType, setProductionType] = useState<(typeof PRODUCTION_TYPES)[number]['id']>('shayla');
  const [regionalStyle, setRegionalStyle] = useState<(typeof REGIONAL_STYLES)[number]['id']>('yanbuawi');
  const [dialect, setDialect] = useState(initialDialect || 'سعودية خليجية');
  const [voiceGender, setVoiceGender] = useState<'male_licensed' | 'female_licensed'>('male_licensed');
  const [bpm, setBpm] = useState(initialBpm || 108);
  const [maqam, setMaqam] = useState<(typeof MAQAMS)[number]['id']>('Bayati');
  const [energyLevel, setEnergyLevel] = useState<(typeof ENERGY_LEVELS)[number]['id']>('energetic');
  const [vocalPower, setVocalPower] = useState<(typeof VOCAL_POWERS)[number]['id']>('strong_resonant');
  const [singingStyle, setSingingStyle] = useState<(typeof SINGING_STYLES)[number]['id']>('lead_with_raddat');
  const [arrangementStyle, setArrangementStyle] =
    useState<(typeof ARRANGEMENTS)[number]['id']>('yanbuawi_simsimiyya_folk');
  const [selectedInstruments, setSelectedInstruments] = useState<string[]>(['سمسمية', 'دف', 'تصفيق']);
  const [lyrics, setLyrics] = useState(initialLyrics || '');
  const [durationSec, setDurationSec] = useState(45);
  const [audioFormat, setAudioFormat] = useState<'mp3' | 'wav'>('mp3');

  // Optional post-processing controls
  const [postEnabled, setPostEnabled] = useState(false);
  const [normalizeLoudness, setNormalizeLoudness] = useState(true);
  const [trimSilence, setTrimSilence] = useState(false);
  const [vocalMusicBalance, setVocalMusicBalance] = useState<'balanced' | 'vocal_forward' | 'warm_music'>('balanced');
  const [enhanceClarity, setEnhanceClarity] = useState(true);
  const [reduceNoise, setReduceNoise] = useState(false);

  const [activeJob, setActiveJob] = useState<AceStepJobClient | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [regeneratingSlot, setRegeneratingSlot] = useState<number | null>(null);
  const persistedJobKeyRef = useRef<string | null>(null);

  // Sync incoming spec title/lyrics when user populates lyrics in chat
  useEffect(() => {
    if (initialLyrics && !lyrics.trim()) {
      setLyrics(initialLyrics);
    }
  }, [initialLyrics, lyrics]);

  useEffect(() => {
    if (initialTitle && title === 'شيلة جديدة عبر ACE-Step 1.5') {
      setTitle(initialTitle);
    }
  }, [initialTitle, title]);

  const toggleInstrument = (inst: string) => {
    setSelectedInstruments((prev) =>
      prev.includes(inst) ? prev.filter((x) => x !== inst) : [...prev, inst].slice(0, 10)
    );
  };

  // Poll active job while QUEUED / SUBMITTED / PROCESSING
  useEffect(() => {
    if (!activeJob) return;
    if (
      activeJob.status === 'COMPLETED' ||
      activeJob.status === 'FAILED' ||
      activeJob.status === 'CANCELLED'
    ) {
      // Persist terminal job state to Firestore once per terminal transition
      const persistKey = `${activeJob.jobId}:${activeJob.status}:${activeJob.audioUrls.length}`;
      if (userUid && persistedJobKeyRef.current !== persistKey) {
        persistedJobKeyRef.current = persistKey;
        saveAceStepJobBundleToFirestore({
          ownerId: userUid,
          musicRequestId: activeJob.musicRequestId,
          jobId: activeJob.jobId,
          title: activeJob.title,
          modelVersion: activeJob.modelVersion,
          lyrics: activeJob.lyrics,
          style: activeJob.style,
          productionType: activeJob.productionType,
          vocalSettings: activeJob.vocalSettings,
          musicSettings: activeJob.musicSettings,
          jobStatus: activeJob.status,
          summaryAr: activeJob.engineeredPrompt?.summaryAr || activeJob.title,
          completedAt: activeJob.completedAt,
          audioUrls: activeJob.audioUrls,
          errorMessage: activeJob.errorMessage,
          totalDurationMs: activeJob.totalDurationMs,
          previews: activeJob.previews.map((p) => ({
            previewId: p.previewId,
            slot: p.slot,
            variant: p.variant,
            status: p.status,
            assetId: p.assetId,
            audioUrl: p.audioUrl,
            mimeType: p.mimeType,
            durationSec: p.durationSec,
            byteSize: p.byteSize,
            sha256: p.sha256,
            isRealAudioVerified: p.isRealAudioVerified,
            errorMessage: p.errorMessage,
          })),
        }).catch(() => {
          // non-blocking Firestore sync
        });
      }
      return;
    }

    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const resp = await authFetch(`/api/music-engine/jobs/${activeJob.jobId}`);
        if (!resp.ok) return;
        const json = await resp.json();
        if (!cancelled && json?.ok && json.job) {
          setActiveJob(json.job);
        }
      } catch {
        // retry on next tick
      }
    }, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeJob, userUid]);

  const handleCheckHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      await onRefreshHealth();
    } finally {
      setCheckingHealth(false);
    }
  }, [onRefreshHealth]);

  const handleSubmitThreePreviews = async () => {
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (lyrics.trim().length < 8) {
      onNotify('error', 'يرجى كتابة الكلمات العربية (٨ أحرف على الأقل) قبل تشغيل محرك ACE-Step 1.5.');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `ace_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const resp = await authFetch('/api/music-engine/ace-step/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          musicRequestId: musicRequestId || undefined,
          productionType,
          regionalStyle,
          dialect,
          voiceGender,
          bpm,
          maqam,
          energyLevel,
          vocalPower,
          singingStyle,
          arrangementStyle,
          instruments: selectedInstruments,
          lyrics,
          durationSec,
          audioFormat,
          previewCount: 3,
          idempotencyKey,
          postProcessing: {
            enabled: postEnabled,
            normalizeLoudness,
            trimSilence,
            vocalMusicBalance,
            enhanceClarity,
            reduceNoise,
            exportFormat: audioFormat,
          },
        }),
      });

      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        onNotify('error', json.error || 'تعذر تشغيل محرك ACE-Step 1.5.');
        return;
      }

      setActiveJob(json.job);
      onNotify('success', 'تم إرسال طلب توليد ٣ معاينات مستقلة إلى محرك ACE-Step 1.5.');
    } catch {
      onNotify('error', 'تعذر الاتصال بالخادم لإرسال طلب ACE-Step 1.5.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async () => {
    if (!activeJob) return;
    try {
      const resp = await authFetch(`/api/music-engine/jobs/${activeJob.jobId}/cancel`, {
        method: 'POST',
      });
      const json = await resp.json();
      if (resp.ok && json.ok && json.job) {
        setActiveJob(json.job);
        onNotify('success', 'تم إلغاء مهمة التوليد في محرك ACE-Step 1.5.');
      }
    } catch {
      onNotify('error', 'تعذر إلغاء المهمة حالياً.');
    }
  };

  const handleRegenerateSlot = async (slot: 1 | 2 | 3) => {
    if (!activeJob) return;
    setRegeneratingSlot(slot);
    try {
      const resp = await authFetch(
        `/api/music-engine/jobs/${activeJob.jobId}/previews/${slot}/regenerate`,
        { method: 'POST' }
      );
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        onNotify('error', json.error || `تعذر إعادة توليد المعاينة ${slot}.`);
        return;
      }
      setActiveJob(json.job);
      onNotify('success', `تم إرسال طلب إعادة توليد المعاينة ${slot} ببذرة صوتية مستقلة.`);
    } catch {
      onNotify('error', 'تعذر إعادة توليد المعاينة حالياً.');
    } finally {
      setRegeneratingSlot(null);
    }
  };

  const isRunning =
    activeJob?.status === 'QUEUED' ||
    activeJob?.status === 'SUBMITTED' ||
    activeJob?.status === 'PROCESSING';

  const isConnected = Boolean(health?.connected);

  return (
    <div className="space-y-5">
      {/* 1. Honest Live Engine Status Header */}
      <div className="rounded-2xl border border-[#242938] bg-[#10131C] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#D4A853]" />
              <h2 className="text-sm sm:text-base font-bold text-[#F5F2EB]">
                محرك ACE-Step 1.5 المستقل — الغناء والموسيقى العربية الحقيقية
              </h2>
            </div>
            <p className="text-xs text-[#A9A295] leading-relaxed">
              توليد غناء عربي وموسيقى متكاملة مباشرة عبر نموذج ACE-Step 1.5 (ترخيص MIT مفتوح المصدر)، بشكل مستقل تماماً عن محرك Google Lyria 4 ودون أي تحويل تلقائي عند الفشل.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold ${
                isConnected
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                  : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
              }`}
            >
              {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{health?.statusLabelAr || 'غير متصل — يتطلب خادم GPU'}</span>
            </span>
            <button
              type="button"
              onClick={handleCheckHealth}
              disabled={checkingHealth}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#2A3042] bg-[#141824] hover:border-[#D4A853] text-xs font-semibold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D4A853] ${checkingHealth ? 'animate-spin' : ''}`} />
              <span>فحص الاتصال</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] pt-1">
          <div className="rounded-lg bg-[#0B0D14] border border-[#1E2230] px-3 py-2">
            <span className="text-[#8E93A3]">الإصدار المعتمد:</span>{' '}
            <span className="font-mono text-[#F5F2EB]">{health?.modelVersion || 'acestep-v15-turbo'}</span>
          </div>
          <div className="rounded-lg bg-[#0B0D14] border border-[#1E2230] px-3 py-2">
            <span className="text-[#8E93A3]">نقطة الخادم:</span>{' '}
            <span className="font-mono text-[#D4A853]">{health?.endpointMasked || 'غير مهيأ'}</span>
          </div>
          <div className="rounded-lg bg-[#0B0D14] border border-[#1E2230] px-3 py-2">
            <span className="text-[#8E93A3]">نظام المعاينات:</span>{' '}
            <span className="text-[#F5F2EB]">٣ معاينات مستقلة (استماع فقط)</span>
          </div>
        </div>

        {!isConnected && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3.5 text-xs text-amber-100 flex items-start gap-2.5 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">المحرك غير متصل حالياً (لا يوجد صوت وهمي ولا تبديل تلقائي لـ Lyria 4)</p>
              <p className="text-amber-200/90">
                {health?.remediationAr ||
                  'لتشغيل التوليد الفعلي عبر ACE-Step 1.5، شغّل خادم API الرسمي (uv run acestep-api) على خادم GPU وأضف ACESTEP_API_BASE_URL في متغيرات بيئة الخادم.'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 2. Musical & Vocal Controls Grid */}
      <div className="rounded-2xl border border-[#242938] bg-[#10131C] p-4 sm:p-5 space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-[#1E2230] pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#D4A853]" />
            <h3 className="text-sm font-bold text-[#F5F2EB]">إعدادات الإنتاج الغنائي والموسيقي (ACE-Step 1.5)</h3>
          </div>
          <span className="text-[11px] text-[#8E93A3]">صوت اصطناعي مرخّص (دون تقليد فنانين)</span>
        </div>

        {/* Title + Production Type */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs">
            <span className="text-[#A9A295] font-semibold">عنوان العمل</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0D14] border border-[#242938] px-3.5 py-2.5 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="text-[#A9A295] font-semibold">اللهجة العربية</span>
            <input
              type="text"
              value={dialect}
              onChange={(e) => setDialect(e.target.value)}
              maxLength={80}
              placeholder="مثال: حجازية ينبعاوية، نجدية، جنوبية، خليجية"
              className="w-full min-h-[44px] rounded-xl bg-[#0B0D14] border border-[#242938] px-3.5 py-2.5 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
            />
          </label>
        </div>

        {/* 6 Production Types */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#A9A295]">نوع العمل (٦ أنواع)</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {PRODUCTION_TYPES.map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => setProductionType(pt.id)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  productionType === pt.id
                    ? 'border-[#D4A853] bg-[#1D180E] text-[#F5DFAA]'
                    : 'border-[#222736] bg-[#0B0D14] text-[#A9A295] hover:text-[#F5F2EB]'
                }`}
              >
                {pt.labelAr}
              </button>
            ))}
          </div>
        </div>

        {/* 8 Regional Styles (Including Yanbuawi) */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#A9A295]">اللون الموسيقي والإيقاع الخليجي والسعودي (٨ ألوان)</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {REGIONAL_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setRegionalStyle(st.id)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  regionalStyle === st.id
                    ? 'border-[#D4A853] bg-[#1D180E] text-[#F5DFAA]'
                    : 'border-[#222736] bg-[#0B0D14] text-[#A9A295] hover:text-[#F5F2EB]'
                }`}
              >
                {st.labelAr}
              </button>
            ))}
          </div>
        </div>

        {/* Voice Gender + BPM + Maqam + Duration */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[#A9A295]">جنس الصوت المرخّص</span>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'male_licensed' as const, label: 'رجالي' },
                { id: 'female_licensed' as const, label: 'نسائي' },
              ].map((vg) => (
                <button
                  key={vg.id}
                  type="button"
                  onClick={() => setVoiceGender(vg.id)}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                    voiceGender === vg.id
                      ? 'border-[#D4A853] bg-[#1D180E] text-[#F5DFAA]'
                      : 'border-[#222736] bg-[#0B0D14] text-[#A9A295]'
                  }`}
                >
                  {vg.label}
                </button>
              ))}
            </div>
          </div>

          <label className="space-y-1.5 text-xs">
            <span className="text-[#A9A295] font-semibold">المقام الموسيقي</span>
            <select
              value={maqam}
              onChange={(e) => setMaqam(e.target.value as (typeof MAQAMS)[number]['id'])}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0D14] border border-[#242938] px-3 text-xs text-[#F5F2EB]"
            >
              {MAQAMS.map((m) => (
                <option key={m.id} value={m.id}>
                  مقام {m.labelAr} ({m.id})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#A9A295] font-semibold">السرعة (BPM)</span>
              <span className="font-mono font-bold text-[#D4A853] tabular-nums">{bpm} BPM</span>
            </div>
            <input
              type="range"
              min={60}
              max={180}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="w-full accent-[#D4A853] mt-2"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#A9A295] font-semibold">المدة (ثانية)</span>
              <span className="font-mono font-bold text-[#D4A853] tabular-nums">{durationSec} ث</span>
            </div>
            <input
              type="range"
              min={20}
              max={180}
              step={5}
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full accent-[#D4A853] mt-2"
            />
          </label>
        </div>

        {/* Energy, Vocal Power, Singing Style, Arrangement */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <label className="space-y-1.5 text-xs">
            <span className="text-[#A9A295] font-semibold">مستوى الطاقة</span>
            <select
              value={energyLevel}
              onChange={(e) => setEnergyLevel(e.target.value as (typeof ENERGY_LEVELS)[number]['id'])}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0D14] border border-[#242938] px-3 text-xs text-[#F5F2EB]"
            >
              {ENERGY_LEVELS.map((el) => (
                <option key={el.id} value={el.id}>
                  {el.labelAr}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="text-[#A9A295] font-semibold">قوة الصوت</span>
            <select
              value={vocalPower}
              onChange={(e) => setVocalPower(e.target.value as (typeof VOCAL_POWERS)[number]['id'])}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0D14] border border-[#242938] px-3 text-xs text-[#F5F2EB]"
            >
              {VOCAL_POWERS.map((vp) => (
                <option key={vp.id} value={vp.id}>
                  {vp.labelAr}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="text-[#A9A295] font-semibold">أسلوب الغناء</span>
            <select
              value={singingStyle}
              onChange={(e) => setSingingStyle(e.target.value as (typeof SINGING_STYLES)[number]['id'])}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0D14] border border-[#242938] px-3 text-xs text-[#F5F2EB]"
            >
              {SINGING_STYLES.map((ss) => (
                <option key={ss.id} value={ss.id}>
                  {ss.labelAr}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="text-[#A9A295] font-semibold">التوزيع الموسيقي</span>
            <select
              value={arrangementStyle}
              onChange={(e) => setArrangementStyle(e.target.value as (typeof ARRANGEMENTS)[number]['id'])}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0D14] border border-[#242938] px-3 text-xs text-[#F5F2EB]"
            >
              {ARRANGEMENTS.map((ar) => (
                <option key={ar.id} value={ar.id}>
                  {ar.labelAr}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Instruments Selector */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#A9A295]">الآلات والإيقاعات المختارة</p>
          <div className="flex flex-wrap gap-2">
            {INSTRUMENTS.map((inst) => {
              const active = selectedInstruments.includes(inst);
              return (
                <button
                  key={inst}
                  type="button"
                  onClick={() => toggleInstrument(inst)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'border-[#D4A853] bg-[#1D180E] text-[#F5DFAA]'
                      : 'border-[#222736] bg-[#0B0D14] text-[#9B968C] hover:text-[#F5F2EB]'
                  }`}
                >
                  {inst}
                </button>
              );
            })}
          </div>
        </div>

        {/* Arabic Lyrics with Tashkeel */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="acestep-lyrics" className="text-xs font-semibold text-[#A9A295]">
              الكلمات العربية (تُرسل حرفياً مع التشكيل واللازمة والردات دون أي اختصار)
            </label>
            <span className="font-mono text-[11px] text-[#8E93A3] tabular-nums">
              {lyrics.length} / 5000 حرف
            </span>
          </div>
          <textarea
            id="acestep-lyrics"
            rows={6}
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            placeholder="أدخل أبيات الشيلة أو الأغنية أو الزفة مع التشكيل العربي الكامل... يمكنك استخدام [Verse] و [Chorus] أو ترك التنسيق التلقائي دون حذف أي كلمة."
            className="w-full rounded-xl bg-[#0B0D14] border border-[#242938] p-3.5 text-sm leading-relaxed text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
          />
        </div>

        {/* Optional Genuine Audio Post-Processing Controls */}
        <div className="rounded-xl border border-[#1E2230] bg-[#0B0D14] p-4 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-xs font-bold text-[#F5F2EB]">
                معالجة صوتية اختيارية بعد التوليد الحقيقي (FFmpeg Post-Processing)
              </p>
              <p className="text-[11px] text-[#8E93A3] mt-0.5">
                تُطبَّق فقط على الملف الصوتي الحقيقي القادم من ACE-Step 1.5 (تطبيع الصوت، إزالة الصمت، وضوح، تقليل تشويش).
              </p>
            </div>
            <input
              type="checkbox"
              checked={postEnabled}
              onChange={(e) => setPostEnabled(e.target.checked)}
              className="w-5 h-5 accent-[#D4A853]"
            />
          </label>

          {postEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-[#1E2230] text-xs">
              <label className="flex items-center gap-2 text-[#CFCBC2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={normalizeLoudness}
                  onChange={(e) => setNormalizeLoudness(e.target.checked)}
                  className="accent-[#D4A853]"
                />
                <span>ضبط مستوى الصوت (-14 LUFS)</span>
              </label>
              <label className="flex items-center gap-2 text-[#CFCBC2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={trimSilence}
                  onChange={(e) => setTrimSilence(e.target.checked)}
                  className="accent-[#D4A853]"
                />
                <span>إزالة الصمت الزائد في البداية</span>
              </label>
              <label className="flex items-center gap-2 text-[#CFCBC2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={enhanceClarity}
                  onChange={(e) => setEnhanceClarity(e.target.checked)}
                  className="accent-[#D4A853]"
                />
                <span>تحسين وضوح الصوت</span>
              </label>
              <label className="flex items-center gap-2 text-[#CFCBC2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={reduceNoise}
                  onChange={(e) => setReduceNoise(e.target.checked)}
                  className="accent-[#D4A853]"
                />
                <span>تقليل التشويش والضوضاء</span>
              </label>
              <label className="space-y-1">
                <span className="text-[#8E93A3]">موازنة الصوت والموسيقى</span>
                <select
                  value={vocalMusicBalance}
                  onChange={(e) =>
                    setVocalMusicBalance(e.target.value as 'balanced' | 'vocal_forward' | 'warm_music')
                  }
                  className="w-full rounded-lg bg-[#121520] border border-[#242938] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                >
                  <option value="balanced">متوازن</option>
                  <option value="vocal_forward">إبراز الغناء</option>
                  <option value="warm_music">دفء موسيقي</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8E93A3]">صيغة المعاينة</span>
                <select
                  value={audioFormat}
                  onChange={(e) => setAudioFormat(e.target.value === 'wav' ? 'wav' : 'mp3')}
                  className="w-full rounded-lg bg-[#121520] border border-[#242938] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                >
                  <option value="mp3">MP3 (192kbps)</option>
                  <option value="wav">WAV (44.1kHz PCM)</option>
                </select>
              </label>
            </div>
          )}
        </div>

        {/* Submit CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-[#A9A295] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#D4A853] shrink-0" />
            <span>لا يتم عرض نجاح التوليد إلا بعد استلام ملفات صوتية حقيقية والتحقق من سلامتها.</span>
          </div>
          <button
            type="button"
            disabled={submitting || isRunning}
            onClick={handleSubmitThreePreviews}
            className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#E2B45A] to-[#D4973E] hover:from-[#ECC26E] hover:to-[#DFAA54] text-[#0B0C10] font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {submitting || isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جارٍ المعالجة عبر ACE-Step 1.5...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>توليد ٣ معاينات حقيقية عبر ACE-Step 1.5</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 3. Live Job Telemetry & 3 Independent Previews */}
      {activeJob && (
        <div className="rounded-2xl border border-[#242938] bg-[#10131C] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2230] pb-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Headphones className="w-4 h-4 text-[#D4A853]" />
                <h3 className="text-sm font-bold text-[#F5F2EB]">
                  حالة التوليد المباشر والمعاينات الثلاث المستقلة
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#8E93A3]">
                <span>
                  المحرك: <strong className="text-[#F5F2EB]">ACE-Step 1.5 ({activeJob.modelVersion})</strong>
                </span>
                <span className="font-mono">Job ID: {activeJob.jobId}</span>
                <span>وقت البدء: {new Date(activeJob.createdAt).toLocaleTimeString('ar-SA')}</span>
                {typeof activeJob.providerProgressPercent === 'number' && (
                  <span className="font-mono text-[#D4A853]">
                    تقدم الخادم الحقيقي: {activeJob.providerProgressPercent}%
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold ${
                  STATUS_BADGE_AR[activeJob.status].cls
                }`}
              >
                {STATUS_BADGE_AR[activeJob.status].label}
              </span>
              {isRunning && (
                <button
                  type="button"
                  onClick={handleCancelJob}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-red-500/40 bg-red-950/30 hover:bg-red-950/50 text-xs font-bold text-red-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>إلغاء التوليد</span>
                </button>
              )}
            </div>
          </div>

          {activeJob.errorMessage && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/25 p-3 text-xs text-red-200">
              {activeJob.errorMessage}
            </div>
          )}

          {/* 3 Independent Preview Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {activeJob.previews.map((prev) => (
              <div
                key={prev.previewId}
                className="rounded-xl border border-[#222736] bg-[#0B0D14] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Music2 className="w-4 h-4 text-[#D4A853]" />
                      <span className="text-sm font-bold text-[#F5F2EB]">
                        المعاينة {prev.slot} (النسخة {prev.variant})
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[#8E93A3]">seed:{prev.seed}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`px-2 py-0.5 rounded border font-semibold ${
                        STATUS_BADGE_AR[prev.status].cls
                      }`}
                    >
                      {prev.status}
                    </span>
                    {typeof prev.providerProgressPercent === 'number' && prev.status === 'PROCESSING' && (
                      <span className="font-mono text-[#D4A853]">{prev.providerProgressPercent}%</span>
                    )}
                    {prev.generationDurationMs && prev.status === 'COMPLETED' && (
                      <span className="font-mono text-[#8E93A3]">
                        {(prev.generationDurationMs / 1000).toFixed(1)}s
                      </span>
                    )}
                  </div>

                  {prev.status === 'COMPLETED' && prev.isRealAudioVerified && prev.audioUrl ? (
                    <ListeningOnlyPreviewAudio preview={prev} />
                  ) : prev.status === 'FAILED' ? (
                    <p className="text-xs text-red-300 leading-relaxed">
                      {prev.errorMessage || 'تعذر استلام ملف صوتي صالح لهذه المعاينة.'}
                    </p>
                  ) : prev.status === 'CANCELLED' ? (
                    <p className="text-xs text-[#8E93A3]">تم إلغاء هذه المعاينة.</p>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[#A9A295] py-3">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4A853]" />
                      <span>
                        {prev.status === 'PROCESSING'
                          ? 'خادم ACE-Step 1.5 يولّد الصوت الحقيقي...'
                          : prev.status === 'SUBMITTED'
                          ? 'تم إرسال المهمة لخادم GPU...'
                          : 'في قائمة الانتظار...'}
                      </span>
                    </div>
                  )}

                  {prev.postProcessingReport?.applied && (
                    <div className="text-[10px] text-emerald-300/90 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>معالجة صوتية: {prev.postProcessingReport.operationsApplied.join(', ')}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[#1A1E2B]">
                  <button
                    type="button"
                    disabled={isRunning || regeneratingSlot === prev.slot}
                    onClick={() => handleRegenerateSlot(prev.slot)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#262C3D] bg-[#131722] hover:border-[#D4A853] text-xs font-bold text-[#F5F2EB] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    <RotateCcw
                      className={`w-3.5 h-3.5 text-[#D4A853] ${
                        regeneratingSlot === prev.slot ? 'animate-spin' : ''
                      }`}
                    />
                    <span>إعادة توليد المعاينة {prev.slot}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
