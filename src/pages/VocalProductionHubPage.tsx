import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Disc3,
  Heart,
  Loader2,
  Lock,
  Mic2,
  Music,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { authFetch } from '../lib/authFetch';
import {
  deleteStudioDraft,
  loadStudioDraft,
  saveStudioDraft,
} from '../services/firestoreService';
import {
  StudioType,
  StructureAnalysisSummary,
  VocalLyricsMelodyEditor,
} from '../components/production/VocalLyricsMelodyEditor';
import {
  VoiceLibraryItem,
  VoiceLibrarySelector,
} from '../components/production/VoiceLibrarySelector';
import {
  ProductionJobSummary,
  StudioRefinementPanel,
} from '../components/production/StudioRefinementPanel';
import { FinalClipPreviewPlayer } from '../components/production/FinalClipPreviewPlayer';
import { MaqamTempoAuditionPanel } from '../components/production/MaqamTempoAuditionPanel';
import { ConceptAuditionDeck } from '../components/production/ConceptAuditionDeck';
import { LyriaCapabilitiesClient } from '../components/producer/producerTypes';
import {
  mapClassicStudioToProducerSpec,
  mapLyriaResponseToProductionJobSummary,
  saveStudioHandoffSpec,
} from '../lib/studioToProducerBridge';

interface StudioSubGenreItem {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  defaultDialect: string;
  defaultMaqam: string;
  defaultBpm: number;
  defaultMood: string;
  defaultRegionalStyle: string;
  allowFemaleVoices: boolean;
}

interface StudioDefinitionItem {
  id: StudioType;
  nameAr: string;
  nameEn: string;
  taglineAr: string;
  defaultDurationSec: number;
  supportsZaffaNames: boolean;
  subGenres: StudioSubGenreItem[];
}

interface ProviderOverviewItem {
  providerId: string;
  name: string;
  priorityTier?: string;
  supportsTrueMelodicSinging: boolean;
  supportsSectionRegeneration?: boolean;
  supportsStemSeparation?: boolean;
  readyForLiveGeneration?: boolean;
  isConfigured?: boolean;
  outputQualityLabel: string;
  estimatedCostPerFullTrackUsd: number;
  commercialLicensingSummaryAr: string;
  limitationsAr: string[];
}

interface CostEstimateSummary {
  providerId: string;
  providerName: string;
  isTrueSingingProvider: boolean;
  isConfiguredOnServer: boolean;
  unitCostUsd: number;
  totalEstimatedUsd: number;
  totalEstimatedSar: number;
  breakdownAr: string;
  pricingDisclaimerAr: string;
}

interface VocalProductionHubPageProps {
  initialStudio: StudioType;
  navigate: (to: string) => void;
}

const TWELVE_STEPS: Array<{ num: number; titleAr: string }> = [
  { num: 1, titleAr: 'نوع العمل' },
  { num: 2, titleAr: 'الكلمات والمقاطع' },
  { num: 3, titleAr: 'اللهجة' },
  { num: 4, titleAr: 'الصوت الغنائي' },
  { num: 5, titleAr: 'الأسلوب الموسيقي' },
  { num: 6, titleAr: 'المقام والإيقاع' },
  { num: 7, titleAr: 'المدة والصيغة' },
  { num: 8, titleAr: 'توليد ٣ تصورات' },
  { num: 9, titleAr: 'الاستماع والمقارنة' },
  { num: 10, titleAr: 'اختيار التصور' },
  { num: 11, titleAr: 'التحرير والتحسين' },
  { num: 12, titleAr: 'المعاينة والتصدير' },
];

const DIALECT_OPTIONS = [
  { id: 'najdi', labelAr: 'نجدية سعودية', descAr: 'فخامة نبطية ومخارج حروف نجدية أصيلة' },
  { id: 'hijazi', labelAr: 'حجازية', descAr: 'ليونة غنائية ومجسّات حجازية راقية' },
  { id: 'janoubi', labelAr: 'جنوبية (عسيرية)', descAr: 'نبرة جبلية حماسية مناسبة للخطوة والعرضة' },
  { id: 'khaleeji', labelAr: 'خليجية حديثة', descAr: 'لهجة خليجية عصرية واسعة الانتشار' },
  { id: 'bedouin_nabati', labelAr: 'بدوية نبطية تراثية', descAr: 'أصالة الشعر النبطي والسامري والهجيني' },
  { id: 'modern_arabic', labelAr: 'عربية حديثة / بيضاء', descAr: 'عربية سلسة للأغاني العربية والرومانسية والسينمائية' },
];

const REGIONAL_STYLE_OPTIONS = [
  { id: 'najdi', labelAr: 'نجدي أصيل (طار ودف وعود)' },
  { id: 'hijazi', labelAr: 'حجازي (خبيتي ومزمار وعود)' },
  { id: 'janoubi', labelAr: 'جنوبي (خطوة وعرضة جنوبية)' },
  { id: 'khaleeji', labelAr: 'خليجي حديث (دوسري ورومبا ووتريات)' },
  { id: 'samri', labelAr: 'سامري تراثي' },
  { id: 'ardah', labelAr: 'عرضة سعودية مهيبة' },
  { id: 'traditional_saudi', labelAr: 'تراثي إنشادي خالص' },
  { id: 'modern_gulf', labelAr: 'استوديوي سينمائي حديث' },
];

const MAQAM_OPTIONS = [
  { id: 'bayati', labelAr: 'البياتي', feelAr: 'أصيل ودافئ (الأكثر شيوعاً في الشيلات والخليجي)' },
  { id: 'hijaz', labelAr: 'الحجاز', feelAr: 'فخم ودرامي ومهيب للعرضة والزفات والطرب' },
  { id: 'rast', labelAr: 'الرست', feelAr: 'وقور وفخور ومشرق للمناسبات الوطنية والأفراح' },
  { id: 'saba', labelAr: 'الصبا', feelAr: 'شجي عميق ومؤثر للرثاء والأغاني الحزينة' },
  { id: 'nahawand', labelAr: 'النهاوند', feelAr: 'عاطفي عصري للأغاني العربية والزفات الملكية' },
  { id: 'kurd', labelAr: 'الكرد', feelAr: 'سلس وحالم للأغاني الرومانسية والخليجية الحديثة' },
  { id: 'ajam', labelAr: 'العجم', feelAr: 'مبهج واحتفالي للأفراح والزفات والمناسبات السعيدة' },
];

const MOOD_OPTIONS = [
  { id: 'luxurious', labelAr: 'فخم وملكي' },
  { id: 'energetic', labelAr: 'حماسي مرتفع الطاقة' },
  { id: 'festive', labelAr: 'احتفالي ومبهج' },
  { id: 'emotional', labelAr: 'عاطفي ومؤثر' },
  { id: 'romantic', labelAr: 'رومانسي حالم' },
  { id: 'shaji', labelAr: 'شجي تراثي' },
  { id: 'sad', labelAr: 'هادئ وحزين' },
  { id: 'epic', labelAr: 'سينمائي ملحمي' },
];

const DURATION_OPTIONS = [
  { sec: 60, labelAr: 'دقيقة واحدة (60ث)' },
  { sec: 120, labelAr: 'دقيقتان (120ث)' },
  { sec: 180, labelAr: '٣ دقائق كاملة (180ث)' },
  { sec: 240, labelAr: '٤ دقائق ممتدة (240ث)' },
];

export const VocalProductionHubPage: React.FC<VocalProductionHubPageProps> = ({
  initialStudio,
  navigate,
}) => {
  const { user, authReady, showToast } = useApp();

  const [studioType, setStudioType] = useState<StudioType>(initialStudio);
  const [step, setStep] = useState<number>(1);
  const [studiosMap, setStudiosMap] = useState<Record<StudioType, StudioDefinitionItem> | null>(null);
  const [voices, setVoices] = useState<VoiceLibraryItem[]>([]);
  const [femaleEligible, setFemaleEligible] = useState<boolean>(false);
  const [providers, setProviders] = useState<ProviderOverviewItem[]>([]);
  const [trueSingingReady, setTrueSingingReady] = useState<boolean>(false);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);

  // Project parameters across the 12 steps
  const [subGenre, setSubGenre] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [lyrics, setLyrics] = useState<string>('');
  const [zaffaNames, setZaffaNames] = useState({ groomName: '', brideName: '', familyName: '' });
  const [useApprovedTashkeel, setUseApprovedTashkeel] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<StructureAnalysisSummary | null>(null);
  const [dialect, setDialect] = useState<string>('najdi');
  const [voiceProfileId, setVoiceProfileId] = useState<string>('male_deep_powerful');
  const [regionalStyle, setRegionalStyle] = useState<string>('najdi');
  const [maqam, setMaqam] = useState<string>('bayati');
  const [mood, setMood] = useState<string>('luxurious');
  const [bpm, setBpm] = useState<number>(100);
  const [durationSec, setDurationSec] = useState<number>(120);
  const [preferredFormat, setPreferredFormat] = useState<'mp3' | 'wav'>('wav');
  const [instrumentalOnly, setInstrumentalOnly] = useState<boolean>(false);
  const [preferredProviderId, setPreferredProviderId] = useState<string>('google_lyria_4');

  // Cost estimate, active job & history
  const [costEstimate, setCostEstimate] = useState<CostEstimateSummary | null>(null);
  const [generating, setGenerating] = useState<boolean>(false);
  const [generatingLyria, setGeneratingLyria] = useState<boolean>(false);
  const [lyriaCapabilities, setLyriaCapabilities] = useState<LyriaCapabilitiesClient | null>(null);
  const [confirmLyriaModalOpen, setConfirmLyriaModalOpen] = useState<boolean>(false);
  const [activeJob, setActiveJob] = useState<ProductionJobSummary | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<'A' | 'B' | 'C'>('A');
  const [vocalBalance, setVocalBalance] = useState<number>(82);
  const [masteringWarmth, setMasteringWarmth] = useState<number>(65);
  const [recentJobs, setRecentJobs] = useState<ProductionJobSummary[]>([]);

  // Firestore Auto-Save Draft state
  const [draftStatus, setDraftStatus] = useState<'idle' | 'loading' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [resumedBanner, setResumedBanner] = useState<{ step: number; title: string } | null>(null);
  const [draftHydrated, setDraftHydrated] = useState<boolean>(false);
  const hasExistingDraftRef = useRef<boolean>(false);
  const lastSavedFingerprintRef = useRef<string>('');
  const suppressDefaultsRef = useRef<boolean>(false);

  // Load live shared Google Lyria 4 capabilities & One-Time Test guard state ($0 read-only)
  useEffect(() => {
    let active = true;
    fetch('/api/producer/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.ok && json.capabilities) {
          setLyriaCapabilities(json.capabilities);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setStudioType((prev) => {
      if (prev !== initialStudio) {
        setStep(1);
        setSubGenre('');
        setTitle('');
        setLyrics('');
        setZaffaNames({ groomName: '', brideName: '', familyName: '' });
        setUseApprovedTashkeel(false);
        setAnalysis(null);
        setActiveJob(null);
        setSelectedVariant('A');
      }
      return initialStudio;
    });
  }, [initialStudio]);

  const loadCatalog = useCallback(async (targetStudio: StudioType, targetSubGenre?: string) => {
    setLoadingCatalog(true);
    try {
      const qs = new URLSearchParams({ studio: targetStudio });
      if (targetSubGenre) qs.set('subGenre', targetSubGenre);
      const res = await authFetch(`/api/production/catalog?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'تعذر تحميل بيانات الاستوديو.');
      setStudiosMap(json.studios || null);
      setVoices(json.voices || []);
      setFemaleEligible(Boolean(json.femaleVoicesEligible));
      setProviders(
        (json.registry?.providers || []).filter(
          (p: ProviderOverviewItem) => p.supportsTrueMelodicSinging
        )
      );
      setTrueSingingReady(Boolean(json.registry?.trueSingingReady));

      const studioDef: StudioDefinitionItem | undefined = json.studios?.[targetStudio];
      if (studioDef && !suppressDefaultsRef.current) {
        const chosenSub =
          studioDef.subGenres.find((g) => g.id === targetSubGenre) || studioDef.subGenres[0];
        if (!targetSubGenre && chosenSub) {
          setSubGenre(chosenSub.id);
          setDialect(chosenSub.defaultDialect);
          setMaqam(chosenSub.defaultMaqam);
          setBpm(chosenSub.defaultBpm);
          setMood(chosenSub.defaultMood);
          setRegionalStyle(chosenSub.defaultRegionalStyle);
          setDurationSec(studioDef.defaultDurationSec);
        }
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'فشل تحميل كتالوج الاستوديوهات', 'error');
    } finally {
      setLoadingCatalog(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadCatalog(studioType);
  }, [studioType, loadCatalog]);

  // Instant Firestore Draft Resume on authReady + studioType change
  useEffect(() => {
    let cancelled = false;
    setDraftHydrated(false);
    setResumedBanner(null);
    hasExistingDraftRef.current = false;
    suppressDefaultsRef.current = false;

    if (!authReady) return;
    if (!user) {
      setDraftStatus('idle');
      setLastSavedAt(null);
      setDraftHydrated(true);
      return;
    }

    const fetchDraft = async () => {
      setDraftStatus('loading');
      try {
        const draft = await loadStudioDraft(user.uid, studioType);
        if (cancelled) return;
        if (draft) {
          hasExistingDraftRef.current = true;
          suppressDefaultsRef.current = true;
          const nextStep = Math.max(1, Math.min(12, Number(draft.step) || 1));
          setStep(nextStep);
          if (draft.subGenre) setSubGenre(draft.subGenre);
          setTitle(draft.title || '');
          setLyrics(draft.lyrics || '');
          setZaffaNames({
            groomName: draft.zaffaGroomName || '',
            brideName: draft.zaffaBrideName || '',
            familyName: draft.zaffaFamilyName || '',
          });
          setUseApprovedTashkeel(Boolean(draft.useApprovedTashkeel));
          if (draft.dialect) setDialect(draft.dialect);
          if (draft.voiceProfileId) setVoiceProfileId(draft.voiceProfileId);
          if (draft.regionalStyle) setRegionalStyle(draft.regionalStyle);
          if (draft.maqam) setMaqam(draft.maqam);
          if (draft.mood) setMood(draft.mood);
          if (draft.bpm) setBpm(draft.bpm);
          if (draft.durationSec) setDurationSec(draft.durationSec);
          if (draft.preferredFormat === 'mp3' || draft.preferredFormat === 'wav') {
            setPreferredFormat(draft.preferredFormat);
          }
          setInstrumentalOnly(Boolean(draft.instrumentalOnly));
          if (draft.preferredProviderId) setPreferredProviderId(draft.preferredProviderId);
          if (draft.selectedVariant === 'A' || draft.selectedVariant === 'B' || draft.selectedVariant === 'C') {
            setSelectedVariant(draft.selectedVariant);
          }
          if (typeof draft.vocalBalance === 'number') setVocalBalance(draft.vocalBalance);
          if (typeof draft.masteringWarmth === 'number') setMasteringWarmth(draft.masteringWarmth);

          if (draft.subGenre) {
            loadCatalog(studioType, draft.subGenre);
          }

          const fp = JSON.stringify({
            studioType,
            step: nextStep,
            subGenre: draft.subGenre || '',
            title: draft.title || '',
            lyrics: draft.lyrics || '',
            zaffaGroomName: draft.zaffaGroomName || '',
            zaffaBrideName: draft.zaffaBrideName || '',
            zaffaFamilyName: draft.zaffaFamilyName || '',
            dialect: draft.dialect || 'najdi',
            voiceProfileId: draft.voiceProfileId || 'male_deep_powerful',
            regionalStyle: draft.regionalStyle || 'najdi',
            maqam: draft.maqam || 'bayati',
            mood: draft.mood || 'luxurious',
            bpm: draft.bpm || 100,
            durationSec: draft.durationSec || 120,
            preferredFormat: draft.preferredFormat || 'wav',
            instrumentalOnly: Boolean(draft.instrumentalOnly),
            preferredProviderId: draft.preferredProviderId || 'google_lyria_4',
            useApprovedTashkeel: Boolean(draft.useApprovedTashkeel),
            selectedVariant: draft.selectedVariant || 'A',
            vocalBalance: typeof draft.vocalBalance === 'number' ? draft.vocalBalance : 82,
            masteringWarmth: typeof draft.masteringWarmth === 'number' ? draft.masteringWarmth : 65,
          });
          lastSavedFingerprintRef.current = fp;

          const hasMeaningfulProgress =
            nextStep > 1 ||
            Boolean((draft.title || '').trim()) ||
            Boolean((draft.lyrics || '').trim()) ||
            Boolean((draft.zaffaGroomName || '').trim()) ||
            Boolean((draft.zaffaBrideName || '').trim());

          if (hasMeaningfulProgress) {
            setResumedBanner({
              step: nextStep,
              title: (draft.title || '').trim() || 'مسودة محفوظة',
            });
          }
          setDraftStatus('saved');
          setLastSavedAt(
            new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
          );
        } else {
          lastSavedFingerprintRef.current = '';
          setDraftStatus('idle');
          setLastSavedAt(null);
        }
      } catch {
        if (!cancelled) {
          setDraftStatus('idle');
        }
      } finally {
        if (!cancelled) {
          setDraftHydrated(true);
        }
      }
    };

    fetchDraft();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, studioType, loadCatalog]);

  // Debounced Quota-Efficient Firestore Auto-Save (>= 1.8s debounce, skips no-op writes)
  useEffect(() => {
    if (!authReady || !user || !draftHydrated) return;

    const payload = {
      studioType,
      step,
      subGenre,
      title,
      lyrics,
      zaffaGroomName: zaffaNames.groomName,
      zaffaBrideName: zaffaNames.brideName,
      zaffaFamilyName: zaffaNames.familyName,
      dialect,
      voiceProfileId,
      regionalStyle,
      maqam,
      mood,
      bpm,
      durationSec,
      preferredFormat,
      instrumentalOnly,
      preferredProviderId,
      useApprovedTashkeel,
      selectedVariant,
      vocalBalance,
      masteringWarmth,
    };

    const hasUserInput =
      hasExistingDraftRef.current ||
      step > 1 ||
      Boolean(title.trim()) ||
      Boolean(lyrics.trim()) ||
      Boolean(zaffaNames.groomName.trim()) ||
      Boolean(zaffaNames.brideName.trim()) ||
      Boolean(zaffaNames.familyName.trim());

    if (!hasUserInput) return;

    const fingerprint = JSON.stringify(payload);
    if (fingerprint === lastSavedFingerprintRef.current) return;

    const timer = window.setTimeout(async () => {
      setDraftStatus('saving');
      try {
        await saveStudioDraft(
          {
            ownerId: user.uid,
            ...payload,
          },
          hasExistingDraftRef.current
        );
        hasExistingDraftRef.current = true;
        lastSavedFingerprintRef.current = fingerprint;
        setDraftStatus('saved');
        setLastSavedAt(
          new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
        );
      } catch {
        setDraftStatus('error');
      }
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [
    authReady,
    user,
    draftHydrated,
    studioType,
    step,
    subGenre,
    title,
    lyrics,
    zaffaNames,
    dialect,
    voiceProfileId,
    regionalStyle,
    maqam,
    mood,
    bpm,
    durationSec,
    preferredFormat,
    instrumentalOnly,
    preferredProviderId,
    useApprovedTashkeel,
    selectedVariant,
    vocalBalance,
    masteringWarmth,
  ]);

  const handleResetDraft = async () => {
    suppressDefaultsRef.current = false;
    setResumedBanner(null);
    setStep(1);
    setTitle('');
    setLyrics('');
    setZaffaNames({ groomName: '', brideName: '', familyName: '' });
    setUseApprovedTashkeel(false);
    setAnalysis(null);
    setActiveJob(null);
    setSelectedVariant('A');
    setVocalBalance(82);
    setMasteringWarmth(65);
    setInstrumentalOnly(false);

    if (user && hasExistingDraftRef.current) {
      try {
        await deleteStudioDraft(user.uid, studioType);
      } catch {
        // ignore if already removed
      }
    }
    hasExistingDraftRef.current = false;
    lastSavedFingerprintRef.current = '';
    setDraftStatus('idle');
    setLastSavedAt(null);
    loadCatalog(studioType);
    showToast('تم مسح المسودة وبدء مشروع جديد.', 'info');
  };

  const loadJobs = useCallback(async () => {
    if (!user) return;
    try {
      const res = await authFetch('/api/production/jobs');
      const json = await res.json();
      if (res.ok && Array.isArray(json.jobs)) {
        setRecentJobs(json.jobs);
      }
    } catch {
      // ignore background fetch error
    }
  }, [user]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    const fetchEstimate = async () => {
      try {
        const res = await fetch('/api/production/cost-estimate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerId: preferredProviderId,
            conceptCount: 3,
            durationSec,
            instrumentalOnly,
          }),
        });
        const json = await res.json();
        if (res.ok && json.estimate) {
          setCostEstimate(json.estimate);
        }
      } catch {
        // ignore
      }
    };
    fetchEstimate();
  }, [preferredProviderId, durationSec, instrumentalOnly]);

  const currentStudio = studiosMap?.[studioType] || null;
  const currentSubGenreObj = useMemo(
    () => currentStudio?.subGenres.find((g) => g.id === subGenre) || currentStudio?.subGenres[0],
    [currentStudio, subGenre]
  );

  const selectedProviderObj = useMemo(
    () => providers.find((p) => p.providerId === preferredProviderId) || providers[0],
    [providers, preferredProviderId]
  );

  const handleSelectStudio = (next: StudioType) => {
    if (next !== studioType) {
      setStudioType(next);
      setSubGenre('');
      setStep(1);
      setTitle('');
      setLyrics('');
      setZaffaNames({ groomName: '', brideName: '', familyName: '' });
      setUseApprovedTashkeel(false);
      setAnalysis(null);
      setActiveJob(null);
      setSelectedVariant('A');
    }
    const route = next === 'song' ? '/studios/songs' : next === 'zaffa' ? '/studios/zaffa' : '/studios/shayla';
    navigate(route);
  };

  const handleSelectSubGenre = (sg: StudioSubGenreItem) => {
    setSubGenre(sg.id);
    setDialect(sg.defaultDialect);
    setMaqam(sg.defaultMaqam);
    setBpm(sg.defaultBpm);
    setMood(sg.defaultMood);
    setRegionalStyle(sg.defaultRegionalStyle);
    loadCatalog(studioType, sg.id);
  };

  const handleLaunchProduction = async () => {
    if (!user) {
      showToast('يرجى تسجيل الدخول أولاً لحفظ مشروع الإنتاج وسجل المهام.', 'info');
      navigate('/auth');
      return;
    }
    if (!lyrics.trim() && !instrumentalOnly) {
      showToast('يرجى إدخال كلمات العمل الغنائي في الخطوة ٢ قبل التوليد.', 'error');
      setStep(2);
      return;
    }

    setGenerating(true);
    try {
      const res = await authFetch('/api/production/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: `proj_${studioType}_${Date.now()}`,
          studioType,
          subGenre: subGenre || currentSubGenreObj?.id || '',
          title: title.trim() || currentSubGenreObj?.nameAr || 'عمل غنائي جديد',
          lyrics,
          dialect,
          voiceProfileId,
          regionalStyle,
          maqam,
          mood,
          bpm,
          durationSec,
          instrumentalOnly,
          preferredProviderId,
          preferredFormat,
          useApprovedTashkeel,
          zaffaNames: studioType === 'zaffa' ? zaffaNames : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'تعذر بدء مهمة الإنتاج الغنائي.');
      setActiveJob(json.job);
      setStep(9);
      loadJobs();
      showToast(
        json.paidCallExecuted
          ? 'اكتمل توليد ٣ تصورات غنائية متمايزة!'
          : 'تم تجهيز ٣ تصورات غنائية متمايزة بالكامل (بوابة الدفع مغلقة — صفر تكلفة مدفوعة).',
        'success'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'تعذر تنفيذ الطلب.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const buildBridgedProducerSpec = () =>
    mapClassicStudioToProducerSpec({
      studioType,
      subGenre: subGenre || currentSubGenreObj?.id || '',
      subGenreLabelAr: currentSubGenreObj?.nameAr,
      title: title.trim() || currentSubGenreObj?.nameAr || 'عمل غنائي جديد',
      lyrics,
      dialect,
      regionalStyle,
      maqam,
      mood,
      bpm,
      durationSec,
      voiceProfileId,
      preferredFormat,
      zaffaNames: studioType === 'zaffa' ? zaffaNames : undefined,
    });

  const handleOpenInIntelligentProducer = () => {
    const bridged = buildBridgedProducerSpec();
    saveStudioHandoffSpec(
      bridged,
      studioType,
      currentStudio?.nameAr || 'الاستوديو الكلاسيكي'
    );
    showToast('تم تجهيز مشروعك للانتقال إلى استوديو المنتج الذكي (Google Lyria 4).', 'success');
    navigate('/producer');
  };

  const executeDirectLyria4Generation = async () => {
    if (!user) {
      showToast('يرجى تسجيل الدخول أولاً للإنتاج عبر محرك Google Lyria 4.', 'info');
      navigate('/auth');
      return;
    }
    if (!lyrics.trim()) {
      showToast('يرجى إدخال كلمات العمل الغنائي في الخطوة ٢ قبل الإرسال إلى Google Lyria 4.', 'error');
      setStep(2);
      return;
    }

    setGeneratingLyria(true);
    try {
      const bridgedSpec = buildBridgedProducerSpec();
      const reqId = `mreq_classic_${studioType}_${Date.now()}`;
      const res = await authFetch('/api/producer/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          musicRequestId: reqId,
          spec: bridgedSpec,
          userApproved: true,
          versionNumber: 1,
          targetModel: 'lyria-4',
          previewSlot: 1,
          idempotencyKey: `idem_classic_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          allowFallbackToLyria35: false,
          mockTestMode: false,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'تعذر إرسال الطلب إلى محرك Google Lyria 4.');
      }

      fetch('/api/producer/capabilities')
        .then((r) => (r.ok ? r.json() : null))
        .then((cap) => {
          if (cap?.ok && cap.capabilities) setLyriaCapabilities(cap.capabilities);
        })
        .catch(() => undefined);

      const mappedJob = mapLyriaResponseToProductionJobSummary({
        studioType,
        subGenre: subGenre || currentSubGenreObj?.id || '',
        title: bridgedSpec.title,
        dialect,
        maqam,
        bpm,
        durationSec,
        voiceProfileId,
        job: json.job,
        result: json.result,
        preview: json.preview,
      });

      setActiveJob(mappedJob);
      setSelectedVariant('A');
      setStep(mappedJob.isTrueSinging ? 12 : 9);
      showToast(
        mappedJob.isTrueSinging
          ? 'اكتمل إنتاج التسجيل الغنائي الحقيقي عبر Google Lyria 4!'
          : 'تم حفظ طلب Google Lyria 4 والبرومبت بحالة بانتظار التفعيل (صفر تكلفة مدفوعة).',
        'success'
      );
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'تعذر الاتصال بمحرك Google Lyria 4.',
        'error'
      );
    } finally {
      setGeneratingLyria(false);
    }
  };

  const lyriaOneTimeArmed = Boolean(
    lyriaCapabilities?.oneTimeTest?.armed && lyriaCapabilities.oneTimeTest.remainingCalls > 0
  );
  const lyriaRequiresConfirm = Boolean(lyriaOneTimeArmed || lyriaCapabilities?.paidGateEnabled);

  const handleRequestDirectLyria4 = () => {
    if (!user) {
      showToast('يرجى تسجيل الدخول أولاً للإنتاج عبر محرك Google Lyria 4.', 'info');
      navigate('/auth');
      return;
    }
    if (!lyrics.trim()) {
      showToast('يرجى إدخال كلمات العمل الغنائي في الخطوة ٢ قبل الإرسال إلى Google Lyria 4.', 'error');
      setStep(2);
      return;
    }
    if (lyriaRequiresConfirm) {
      setConfirmLyriaModalOpen(true);
      return;
    }
    void executeDirectLyria4Generation();
  };

  const handleSelectConcept = async (variant: 'A' | 'B' | 'C') => {
    setSelectedVariant(variant);
    if (activeJob && user) {
      try {
        const res = await authFetch(`/api/production/jobs/${activeJob.jobId}/select`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ variant }),
        });
        const json = await res.json();
        if (res.ok && json.job) setActiveJob(json.job);
      } catch {
        // ignore
      }
    }
    setStep(11);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Top Studio Switcher (3 Independent Studios) */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#D4A853]">
              محرك الغناء الحقيقي الكامل · Full Song Generation
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F5F2EB] mt-1">
              {currentStudio?.nameAr || 'استوديو الإنتاج الغنائي بالذكاء الاصطناعي'}
            </h1>
            <p className="text-sm text-[#9B968C] mt-1 max-w-2xl">
              {currentStudio?.taglineAr}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenInIntelligentProducer}
              className="px-3.5 py-2 rounded-xl border border-[#D4A853]/50 bg-[#1B170D] hover:bg-[#262010] text-xs font-extrabold text-[#F2D186] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#D4A853]" />
              <span>فتح في المنتج الذكي (Google Lyria 4)</span>
            </button>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#10131B] border border-[#222634]">
              {[
                { id: 'shayla' as StudioType, label: 'استوديو الشيلات', icon: Mic2 },
                { id: 'song' as StudioType, label: 'استوديو الأغاني', icon: Music },
                { id: 'zaffa' as StudioType, label: 'استوديو الزفات', icon: Heart },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = studioType === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectStudio(tab.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#D4A853] text-[#0B0C10]'
                        : 'text-[#A9A295] hover:text-[#F5F2EB]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Honest Engine Readiness Banner (NEVER pretends paid singing is active when gated!) */}
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
            trueSingingReady
              ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-100'
              : 'bg-[#15130E] border-[#D4A853]/35 text-[#EFE7D4]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {trueSingingReady ? (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-4 h-4 text-[#D4A853] shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <p className="font-bold">
                {trueSingingReady
                  ? 'محرك الغناء الحقيقي (Full Song Generation) مفعّل وجاهز للتوليد.'
                  : 'بوابة التوليد المدفوع مغلقة بأمان — وضع التجهيز والبناء والاختبار (صفر تكلفة مدفوعة)'}
              </p>
              <p className="text-[#B8B0A0]">
                {trueSingingReady
                  ? 'يولّد صوت مغنٍ حقيقي مع اللحن والتوزيع في عملية واحدة — ولا يخلطه بالإلقاء الشعري (TTS).'
                  : 'تم ربط محوّل Google Lyria 4 (أساسي) وLyria 3.5 وElevenLabs (احتياطي) برمجياً؛ لن يتم استدعاء أي واجهة مدفوعة ولن يُستبدل الغناء بإلقاء TTS قبل موافقتك وتفعيل المفتاح المدفوع على الخادم.'}
              </p>
            </div>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-[#D4A853] whitespace-nowrap">
            المزود الأساسي: Google Lyria 4 (~$0.10/طلب)
          </span>
        </div>

        {/* Cloud Auto-Save Draft & Instant Resume Bar */}
        <div className="rounded-xl bg-[#0F1219] border border-[#1F2330] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#B8B0A0]">
            {!user ? (
              <>
                <CloudOff className="w-4 h-4 text-[#7E8392] shrink-0" />
                <span>
                  سجّل الدخول لحفظ مسودتك تلقائياً في السحابة واستئنافها فوراً من أي جهاز.
                </span>
              </>
            ) : draftStatus === 'loading' ? (
              <>
                <Loader2 className="w-4 h-4 text-[#D4A853] animate-spin shrink-0" />
                <span>جارٍ فحص المسودة المحفوظة في السحابة...</span>
              </>
            ) : draftStatus === 'saving' ? (
              <>
                <Loader2 className="w-4 h-4 text-[#D4A853] animate-spin shrink-0" />
                <span className="text-[#EAE5DA]">جارٍ حفظ المسودة تلقائياً في السحابة...</span>
              </>
            ) : draftStatus === 'saved' ? (
              <>
                <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-[#EAE5DA]">
                  {resumedBanner
                    ? `تم استئناف مسودتك تلقائياً («${resumedBanner.title}» · الخطوة ${resumedBanner.step})`
                    : 'محفوظ تلقائياً في السحابة'}
                  {lastSavedAt ? ` · ${lastSavedAt}` : ''}
                </span>
              </>
            ) : draftStatus === 'error' ? (
              <>
                <CloudOff className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-amber-200">
                  تعذر الحفظ التلقائي لحظياً — سيُعاد الحفظ تلقائياً عند التعديل التالي.
                </span>
              </>
            ) : (
              <>
                <Cloud className="w-4 h-4 text-[#7E8392] shrink-0" />
                <span>الحفظ التلقائي السحابي مفعّل — ستُحفظ خطواتك وكلماتك تلقائياً.</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!user ? (
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="px-3 py-1 rounded-lg bg-[#1A1F2D] hover:bg-[#242B3E] text-[#D4A853] font-semibold cursor-pointer whitespace-nowrap"
              >
                تسجيل الدخول للحفظ
              </button>
            ) : (
              (hasExistingDraftRef.current || resumedBanner || lyrics.trim() || step > 1) && (
                <button
                  type="button"
                  onClick={handleResetDraft}
                  className="px-3 py-1 rounded-lg bg-[#171B26] hover:bg-[#22283A] border border-[#282F42] text-[#D6D2C8] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#D4A853]" />
                  <span>مسودة جديدة</span>
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* 12-Step Production Flow Navigator */}
      <div className="rounded-xl bg-[#0F1219] border border-[#1F2330] p-3">
        <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
          <span className="text-xs font-bold text-[#F5F2EB]">
            مسار الإنتاج الاحترافي (١٢ خطوة)
          </span>
          <span className="font-mono text-xs tabular-nums text-[#D4A853]">
            الخطوة {step} / 12 · {TWELVE_STEPS[step - 1]?.titleAr}
          </span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-1.5">
          {TWELVE_STEPS.map((s) => {
            const isCurrent = step === s.num;
            const isDone = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`px-2.5 py-2 rounded-lg text-xs text-start transition-colors cursor-pointer flex items-center gap-2 border ${
                  isCurrent
                    ? 'bg-[#1D1B14] border-[#D4A853] text-[#F5F2EB] font-bold'
                    : isDone
                    ? 'bg-[#131722] border-[#252B3B] text-[#D6D2C8]'
                    : 'bg-[#0B0D13] border-[#1A1E29] text-[#8A8F9E] hover:text-[#F5F2EB]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-md font-mono text-[11px] tabular-nums flex items-center justify-center shrink-0 ${
                    isCurrent
                      ? 'bg-[#D4A853] text-[#0B0C10] font-bold'
                      : isDone
                      ? 'bg-[#22283A] text-[#D4A853]'
                      : 'bg-[#151822] text-[#7C808E]'
                  }`}
                >
                  {isDone ? <Check className="w-3 h-3" /> : s.num}
                </span>
                <span className="truncate">{s.titleAr}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Step Workspace */}
      <div className="rounded-2xl bg-[#0E1118] border border-[#1E2230] p-5 sm:p-6 space-y-6">
        {loadingCatalog ? (
          <div className="py-12 text-center text-sm text-[#9B968C]">
            جارٍ تحميل الاستوديو ومكتبة الأصوات...
          </div>
        ) : (
          <>
            {/* STEP 1: Work Type & Sub-Genre */}
            {step === 1 && currentStudio && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#F5F2EB]">
                      ١. اختيار نوع العمل في {currentStudio.nameAr}
                    </h2>
                    <p className="text-xs text-[#9B968C] mt-0.5">
                      اختر التخصص الدقيق ليضبط الاستوديو القالب اللحني والمقام والإيقاع والأصوات المناسبة تلقائياً.
                    </p>
                  </div>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="عنوان المشروع (اختياري)"
                    className="rounded-lg bg-[#0A0C12] border border-[#242836] px-3.5 py-2 text-sm text-[#F5F2EB] w-full sm:w-64 focus:outline-none focus:border-[#D4A853]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {currentStudio.subGenres.map((sg) => {
                    const selected = sg.id === (subGenre || currentSubGenreObj?.id);
                    return (
                      <button
                        key={sg.id}
                        type="button"
                        onClick={() => handleSelectSubGenre(sg)}
                        className={`text-start rounded-xl p-4 border transition-colors cursor-pointer space-y-1.5 ${
                          selected
                            ? 'bg-[#17150F] border-[#D4A853] ring-1 ring-[#D4A853]/30'
                            : 'bg-[#12151E] border-[#222634] hover:border-[#343B50]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#F5F2EB]">{sg.nameAr}</span>
                          {selected && <Check className="w-4 h-4 text-[#D4A853] shrink-0" />}
                        </div>
                        <p className="text-xs leading-relaxed text-[#9B968C]">{sg.descriptionAr}</p>
                        <div className="text-[11px] text-[#7E8392] pt-1 font-mono tabular-nums">
                          {sg.defaultBpm} BPM · مقام {sg.defaultMaqam}
                          {sg.allowFemaleVoices ? ' · رجالي/نسائي' : ' · أصوات رجالية'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 2: Lyrics & Structure Editor */}
            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F2EB]">
                    ٢. محرر الكلمات والألحان وتقسيم المقاطع
                  </h2>
                  <p className="text-xs text-[#9B968C] mt-0.5">
                    اكتب الكلمات يدوياً أو اطلب مساعدة الذكاء الاصطناعي، وقسّمها إلى مقدمة وكوبليهات ولازمة وخاتمة مع كشف البحر والقافية وضبط النطق.
                  </p>
                </div>
                <VocalLyricsMelodyEditor
                  studioType={studioType}
                  subGenre={subGenre || currentSubGenreObj?.id || ''}
                  subGenreLabelAr={currentSubGenreObj?.nameAr || ''}
                  dialect={dialect}
                  mood={mood}
                  bpm={bpm}
                  lyrics={lyrics}
                  onChangeLyrics={setLyrics}
                  zaffaNames={zaffaNames}
                  onChangeZaffaNames={setZaffaNames}
                  useApprovedTashkeel={useApprovedTashkeel}
                  onToggleApprovedTashkeel={setUseApprovedTashkeel}
                  analysis={analysis}
                  onAnalysisChange={setAnalysis}
                  isAuthenticated={Boolean(user)}
                  onRequireAuth={() => navigate('/auth')}
                />
              </div>
            )}

            {/* STEP 3: Dialect */}
            {step === 3 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F2EB]">٣. اختيار اللهجة والأداء اللغوي</h2>
                  <p className="text-xs text-[#9B968C] mt-0.5">
                    توجّه اللهجة مخارج الحروف والزخارف الغنائية وطريقة نطق الكلمات في محرك الغناء الحقيقي.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {DIALECT_OPTIONS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDialect(d.id)}
                      className={`text-start rounded-xl p-4 border transition-colors cursor-pointer space-y-1 ${
                        dialect === d.id
                          ? 'bg-[#17150F] border-[#D4A853]'
                          : 'bg-[#12151E] border-[#222634] hover:border-[#343B50]'
                      }`}
                    >
                      <p className="text-sm font-bold text-[#F5F2EB]">{d.labelAr}</p>
                      <p className="text-xs text-[#9B968C]">{d.descAr}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 4: Singing Voice Library */}
            {step === 4 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F2EB]">
                    ٤. اختيار الصوت الغنائي من المكتبة الأصلية المرخّصة
                  </h2>
                  <p className="text-xs text-[#9B968C] mt-0.5">
                    أصوات غنائية أصلية متنوعة (رجالية، نسائية متى ناسب نوع الإنتاج، شابة وناضجة، إقليمية وطربية) مع الحفاظ على هوية الصوت عبر التعديلات في Google Lyria 4.
                  </p>
                </div>
                <VoiceLibrarySelector
                  voices={voices}
                  selectedVoiceId={voiceProfileId}
                  onSelectVoice={setVoiceProfileId}
                  femaleVoicesEligible={femaleEligible}
                  activeProviderId={preferredProviderId}
                  studioType={studioType}
                  maqam={maqam}
                  bpm={bpm}
                  regionalStyle={regionalStyle}
                />
              </div>
            )}

            {/* STEP 5: Musical Style & Emotion */}
            {step === 5 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F2EB]">
                    ٥. اختيار الأسلوب الموسيقي والإحساس العام
                  </h2>
                </div>
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#D4A853]">الهوية الإقليمية والتوزيع الموسيقي</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {REGIONAL_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRegionalStyle(opt.id)}
                        className={`text-start rounded-xl px-3.5 py-3 border text-xs font-semibold transition-colors cursor-pointer ${
                          regionalStyle === opt.id
                            ? 'bg-[#17150F] border-[#D4A853] text-[#F5F2EB]'
                            : 'bg-[#12151E] border-[#222634] text-[#A9A295] hover:text-[#F5F2EB]'
                        }`}
                      >
                        {opt.labelAr}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#D4A853]">الطابع التعبيري والانفعال الصوتي</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {MOOD_OPTIONS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMood(m.id)}
                        className={`rounded-xl px-3.5 py-2.5 border text-xs font-semibold transition-colors cursor-pointer ${
                          mood === m.id
                            ? 'bg-[#17150F] border-[#D4A853] text-[#F5F2EB]'
                            : 'bg-[#12151E] border-[#222634] text-[#A9A295] hover:text-[#F5F2EB]'
                        }`}
                      >
                        {m.labelAr}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 6: Maqam & Tempo (BPM) with Live Auditioning */}
            {step === 6 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F2EB]">
                    ٦. اختيار المقام العربي وسرعة الإيقاع (BPM) مع المعاينة الصوتية الفورية
                  </h2>
                  <p className="text-xs text-[#9B968C] mt-0.5">
                    جرّب نغمة كل مقام على حدة أو استمع فوراً لانسجام المقام مع سرعة الإيقاع المختارة قبل التوليد.
                  </p>
                </div>
                <MaqamTempoAuditionPanel
                  maqams={MAQAM_OPTIONS}
                  selectedMaqam={maqam}
                  onSelectMaqam={setMaqam}
                  bpm={bpm}
                  onChangeBpm={setBpm}
                  studioType={studioType}
                  regionalStyle={regionalStyle}
                />
              </div>
            )}

            {/* STEP 7: Duration, Format & Provider */}
            {step === 7 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F2EB]">
                    ٧. تحديد المدة وجودة الإخراج ومزود الغناء الحقيقي
                  </h2>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.sec}
                      type="button"
                      onClick={() => setDurationSec(opt.sec)}
                      className={`rounded-xl p-3.5 border text-xs font-bold font-mono tabular-nums cursor-pointer ${
                        durationSec === opt.sec
                          ? 'bg-[#17150F] border-[#D4A853] text-[#D4A853]'
                          : 'bg-[#12151E] border-[#222634] text-[#D6D2C8]'
                      }`}
                    >
                      {opt.labelAr}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#12151E] border border-[#222634] p-4 space-y-2">
                    <p className="text-xs font-bold text-[#F5F2EB]">صيغة الملف المطلوبة</p>
                    <div className="flex gap-2">
                      {(['wav', 'mp3'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setPreferredFormat(fmt)}
                          className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase border cursor-pointer ${
                            preferredFormat === fmt
                              ? 'bg-[#D4A853] text-[#0B0C10] border-[#D4A853]'
                              : 'bg-[#0B0D13] text-[#A9A295] border-[#242836]'
                          }`}
                        >
                          {fmt === 'wav' ? 'WAV استوديوي' : 'MP3 مضغوط'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#12151E] border border-[#222634] p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-[#F5F2EB]">وضع النسخة الموسيقية فقط</p>
                      <p className="text-[11px] text-[#9B968C] mt-0.5">
                        فعّل هذا الخيار إذا أردت توزيعاً موسيقياً بدون غناء (Instrumental Only)
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={instrumentalOnly}
                      onChange={(e) => setInstrumentalOnly(e.target.checked)}
                      className="w-5 h-5 accent-[#D4A853] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Unified Provider Selection */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#D4A853]">
                    طبقة المزودين الموحدة (Full Song Generation Providers)
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {providers.map((prov) => {
                      const active = preferredProviderId === prov.providerId;
                      return (
                        <button
                          key={prov.providerId}
                          type="button"
                          onClick={() => setPreferredProviderId(prov.providerId)}
                          className={`text-start rounded-xl p-4 border transition-colors cursor-pointer space-y-2 ${
                            active
                              ? 'bg-[#17150F] border-[#D4A853]'
                              : 'bg-[#12151E] border-[#222634] hover:border-[#343B50]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#F5F2EB]">{prov.name}</span>
                            {active && <Check className="w-4 h-4 text-[#D4A853] shrink-0" />}
                          </div>
                          <p className="text-[11px] text-[#9B968C]">{prov.outputQualityLabel}</p>
                          <div className="text-[11px] text-[#B8B0A0] pt-1 border-t border-[#1D212D] font-mono tabular-nums">
                            ~${prov.estimatedCostPerFullTrackUsd.toFixed(2)} / مسار ·{' '}
                            {prov.readyForLiveGeneration || prov.isConfigured
                              ? 'مفعّل على الخادم'
                              : 'جاهز · بانتظار المفتاح المدفوع'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 8: Pre-Generation Cost Review & Launch 3 Distinct Concepts */}
            {step === 8 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F2EB]">
                    ٨. مراجعة الإعدادات وتقدير التكلفة وتوليد ٣ تصورات غنائية مختلفة فعلياً
                  </h2>
                  <p className="text-xs text-[#9B968C] mt-0.5">
                    يُنتج النظام ٣ تصورات متمايزة (أ / ب / ج) تختلف في اللحن والأداء والتوزيع الموسيقي وليست مجرد تغيير في مستوى الصوت.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#12151E] border border-[#222634] p-4 space-y-2 text-xs">
                    <p className="font-bold text-[#D4A853]">ملخص المشروع قبل التنفيذ</p>
                    <div className="space-y-1.5 text-[#D6D2C8]">
                      <p>الاستوديو: <strong>{currentStudio?.nameAr}</strong></p>
                      <p>النوع الفرعي: <strong>{currentSubGenreObj?.nameAr}</strong></p>
                      <p>اللهجة والمقام: <strong>{dialect} · {maqam} · {bpm} BPM</strong></p>
                      <p>الصوت المختار: <strong>{voices.find((v) => v.voiceId === voiceProfileId)?.displayNameAr || voiceProfileId}</strong></p>
                      <p>الوضع المطلوب: <strong>{instrumentalOnly ? 'نسخة موسيقية فقط (instrumental_only)' : 'غناء حقيقي كامل (true_melodic_singing)'}</strong></p>
                      <p>عدد كلمات النص المحفوظ: <strong className="font-mono tabular-nums">{lyrics.trim() ? lyrics.trim().split(/\s+/).length : 0}</strong> كلمة</p>
                    </div>
                  </div>

                  {costEstimate && (
                    <div className="rounded-xl bg-[#12151E] border border-[#222634] p-4 space-y-2 text-xs">
                      <p className="font-bold text-[#D4A853]">حاسبة التكلفة التقديرية (CostEstimationService)</p>
                      <div className="flex items-baseline gap-3 py-1">
                        <span className="font-mono text-2xl font-extrabold tabular-nums text-[#F5F2EB]">
                          ${costEstimate.totalEstimatedUsd.toFixed(2)}
                        </span>
                        <span className="font-mono text-sm tabular-nums text-[#D4A853]">
                          (~{costEstimate.totalEstimatedSar.toFixed(2)} ر.س)
                        </span>
                      </div>
                      <p className="text-[#D6D2C8]">{costEstimate.breakdownAr}</p>
                      <p className="text-[11px] text-[#9B968C] pt-1 border-t border-[#1E222F]">
                        {costEstimate.pricingDisclaimerAr}
                      </p>
                    </div>
                  )}
                </div>

                {/* Shared Google Lyria 4 Engine Card (Primary Engine Wiring for All 3 Classic Studios) */}
                <div className="rounded-2xl border border-[#D4A853]/45 bg-[#15130C] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#D4A853]" />
                      <h3 className="text-sm font-extrabold text-[#F5DFAA]">
                        التشغيل عبر محرك Google Lyria 4 المشترك
                      </h3>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-[#D4A853] tabular-nums">
                      {lyriaOneTimeArmed
                        ? `One-Time Test (${lyriaCapabilities?.oneTimeTest?.remainingCalls}/${lyriaCapabilities?.oneTimeTest?.maxCalls}) · $0.10`
                        : lyriaCapabilities?.paidGateEnabled
                        ? 'Google lyria-4 Live'
                        : 'Safe Standby ($0 — لا خصم تلقائي)'}
                    </span>
                  </div>

                  <p className="text-xs text-[#D8CDB5] leading-relaxed">
                    يربط هذا الاستوديو إعداداتك وكلماتك{studioType === 'zaffa' ? ' وأسماء العرسان' : ''} مباشرة بنفس محرك Google Lyria 4 المحمي بحارس الاستدعاء الواحد ومنع إعادة المحاولة المدفوعة تلقائياً.
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleOpenInIntelligentProducer}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#E2B45A] to-[#D4973E] hover:from-[#ECC574] hover:to-[#E0A750] text-[#0B0C10] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>فتح ومراجعة النطق في المنتج الذكي (المسار الرئيسي)</span>
                    </button>

                    <button
                      type="button"
                      disabled={generatingLyria || generating}
                      onClick={handleRequestDirectLyria4}
                      className="px-4 py-2.5 rounded-xl border border-[#D4A853]/60 bg-[#0F121B] hover:bg-[#191E2D] text-[#F2D186] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {generatingLyria ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4A853]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[#D4A853]" />
                      )}
                      <span>
                        {generatingLyria
                          ? 'جارٍ الإرسال إلى Google Lyria 4...'
                          : lyriaOneTimeArmed
                          ? 'إرسال مباشر إلى Google Lyria 4 (مرة واحدة)'
                          : 'حفظ وإرسال عبر محرك Google Lyria 4 من هنا'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E222F]">
                  <div className="flex items-center gap-2 text-xs text-[#A9A295]">
                    <AlertTriangle className="w-4 h-4 text-[#D4A853] shrink-0" />
                    <span>
                      {trueSingingReady
                        ? 'أو استخدم مخطط التصورات الثلاثة الكلاسيكي أدناه.'
                        : 'بوابة التصورات الثلاثة الكلاسيكية بوضع آمن — صفر تكلفة مدفوعة.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={generating || generatingLyria}
                    onClick={handleLaunchProduction}
                    className="px-5 py-2.5 rounded-xl border border-[#2C3245] bg-[#141824] hover:border-[#D4A853]/60 text-[#E5DFD2] text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#D4A853]" />
                    <span>
                      {generating
                        ? 'جارٍ تجهيز التصورات الثلاثة...'
                        : 'تجهيز مخطط التصورات الثلاثة الكلاسيكي (A / B / C)'}
                    </span>
                  </button>
                </div>

                {/* Confirmation Modal before Direct Paid / One-Time Test Lyria 4 Dispatch */}
                {confirmLyriaModalOpen && (
                  <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    role="dialog"
                    aria-modal="true"
                  >
                    <div className="w-full max-w-md rounded-2xl border border-[#D4A853]/60 bg-[#0F121B] p-5 space-y-4 shadow-2xl">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-5 h-5 text-[#D4A853] shrink-0" />
                          <h4 className="text-sm font-extrabold text-[#F5F2EB]">
                            تأكيد الإرسال المباشر إلى Google Lyria 4
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirmLyriaModalOpen(false)}
                          className="p-1 text-[#8E93A2] hover:text-[#F5F2EB] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[#D6D1C6] leading-relaxed">
                        سيتم إرسال طلب غنائي واحد فقط إلى <span className="font-mono text-[#D4A853]">Google lyria-4</span> بتكلفة متوقعة $0.10 دون أي إعادة محاولة تلقائية أو تبديل نموذج، وسيُقفل حارس التجربة الواحدة تلقائياً فور التنفيذ.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={generatingLyria}
                          onClick={() => {
                            setConfirmLyriaModalOpen(false);
                            void executeDirectLyria4Generation();
                          }}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-[#D4A853] hover:bg-[#E4BC6A] text-[#0B0C10] text-xs font-extrabold cursor-pointer"
                        >
                          تأكيد وإرسال الآن
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmLyriaModalOpen(false)}
                          className="py-2.5 px-4 rounded-xl border border-[#2C3245] text-xs font-bold text-[#C8C3B8] cursor-pointer"
                        >
                          تراجع
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEPS 9 & 10: Audition & Compare 3 Distinct Concepts (A / B / C) */}
            {(step === 9 || step === 10) && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-[#F5F2EB]">
                      ٩–١٠. مقارنة واختيار أحد التصورات الغنائية الثلاثة (A / B / C)
                    </h2>
                    <p className="text-xs text-[#9B968C] mt-0.5">
                      كل تصور يحمل خطاً لحنياً وأداءً صوتياً وتوزيعاً موسيقياً مستقلاً عن الآخرين.
                    </p>
                  </div>
                  {activeJob && (
                    <span className="font-mono text-xs tabular-nums text-[#D4A853]">
                      {activeJob.providerName} · {activeJob.actualClassification}
                    </span>
                  )}
                </div>

                {!activeJob ? (
                  <div className="rounded-xl border border-[#222634] bg-[#12151E] p-8 text-center space-y-3">
                    <Disc3 className="w-8 h-8 text-[#D4A853] mx-auto" />
                    <p className="text-sm text-[#D6D2C8]">
                      لم تُنشئ مهمة توليد بعد. انتقل إلى الخطوة ٨ لتجهيز ٣ تصورات غنائية متمايزة.
                    </p>
                    <button
                      type="button"
                      onClick={() => setStep(8)}
                      className="px-4 py-2 rounded-lg bg-[#D4A853] text-[#0B0C10] text-xs font-bold cursor-pointer"
                    >
                      الانتقال إلى الخطوة ٨
                    </button>
                  </div>
                ) : (
                  <ConceptAuditionDeck
                    activeJob={activeJob}
                    selectedVariant={selectedVariant}
                    studioType={studioType}
                    subGenre={subGenre || currentSubGenreObj?.id || ''}
                    title={title}
                    regionalStyle={regionalStyle}
                    mood={mood}
                    voiceProfileId={voiceProfileId}
                    vocalBalance={vocalBalance}
                    masteringWarmth={masteringWarmth}
                    onSelectConcept={handleSelectConcept}
                  />
                )}
              </div>
            )}

            {/* STEP 11: Studio Refinement Tools & Mastering */}
            {step === 11 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F2EB]">
                    ١١. أدوات التحرير الاستوديوي والماسترنغ
                  </h2>
                  <p className="text-xs text-[#9B968C] mt-0.5">
                    أعد توليد مقطع محدد، مدّد الأغنية، استخرج نسخة موسيقية أو مسارات (Stems)، واضبط توازن الصوت والدفء قبل المعاينة النهائية في الخطوة ١٢.
                  </p>
                </div>
                <StudioRefinementPanel
                  activeJob={activeJob}
                  selectedVariant={selectedVariant}
                  providerSupportsMultiTurn={Boolean(selectedProviderObj?.supportsSectionRegeneration)}
                  providerSupportsStems={Boolean(selectedProviderObj?.supportsStemSeparation)}
                  vocalBalance={vocalBalance}
                  onChangeVocalBalance={setVocalBalance}
                  masteringWarmth={masteringWarmth}
                  onChangeMasteringWarmth={setMasteringWarmth}
                  onJobUpdated={(updated) => {
                    setActiveJob(updated);
                    loadJobs();
                  }}
                  onJumpToStep={(s) => setStep(s)}
                />
              </div>
            )}

            {/* STEP 12: Real Playable Clip Preview, Final Approval & Export */}
            {step === 12 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F2EB]">
                    ١٢. المعاينة الصوتية الفعلية والاعتماد والتصدير النهائي
                  </h2>
                  <p className="text-xs text-[#9B968C] mt-0.5">
                    استمع الآن إلى معاينة فعلية لمقطع من{' '}
                    {studioType === 'zaffa'
                      ? 'الزفة'
                      : studioType === 'song'
                      ? 'الأغنية'
                      : 'الشيلة'}{' '}
                    (المقدمة، الكوبليه، اللازمة، أو الخاتمة) وقارن بين التصورات قبل الاعتماد النهائي والتصدير.
                  </p>
                </div>
                <FinalClipPreviewPlayer
                  studioType={studioType}
                  studioNameAr={currentStudio?.nameAr || 'الاستوديو الصوتي'}
                  subGenre={subGenre || currentSubGenreObj?.id || ''}
                  subGenreLabelAr={currentSubGenreObj?.nameAr || ''}
                  title={title}
                  lyrics={lyrics}
                  zaffaNames={studioType === 'zaffa' ? zaffaNames : undefined}
                  dialect={dialect}
                  voiceLabelAr={
                    voices.find((v) => v.voiceId === voiceProfileId)?.displayNameAr || voiceProfileId
                  }
                  regionalStyle={regionalStyle}
                  maqam={maqam}
                  mood={mood}
                  bpm={bpm}
                  durationSec={durationSec}
                  preferredFormat={preferredFormat}
                  vocalBalance={vocalBalance}
                  masteringWarmth={masteringWarmth}
                  activeJob={activeJob}
                  selectedVariant={selectedVariant}
                  onSelectVariant={(v) => setSelectedVariant(v)}
                  onJumpToStep={(s) => setStep(s)}
                />
              </div>
            )}
          </>
        )}

        {/* Step Navigation Footer */}
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#1D212D]">
          <button
            type="button"
            disabled={step <= 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="px-4 py-2 rounded-lg border border-[#272B3A] bg-[#131722] hover:bg-[#1B202E] text-xs font-semibold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <ChevronRight className="w-4 h-4" />
            <span>الخطوة السابقة</span>
          </button>

          <span className="text-xs text-[#8A8F9E] hidden sm:inline">
            {TWELVE_STEPS[step - 1]?.titleAr}
          </span>

          <button
            type="button"
            disabled={step >= 12}
            onClick={() => setStep((s) => Math.min(12, s + 1))}
            className="px-4 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E1BA68] text-[#0B0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <span>الخطوة التالية</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Generation Jobs Log (Recent Projects & Version History) */}
      <div className="rounded-2xl bg-[#0E1118] border border-[#1E2230] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#D4A853]" />
            <h3 className="text-sm font-bold text-[#F5F2EB]">سجل عمليات الإنتاج الغنائي</h3>
          </div>
          <button
            type="button"
            onClick={loadJobs}
            className="text-xs text-[#9B968C] hover:text-[#F5F2EB] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث</span>
          </button>
        </div>

        {recentJobs.length === 0 ? (
          <p className="text-xs text-[#8A8F9E] py-3">
            لا توجد مهام إنتاج غنائي مسجّلة بعد. أكمل الخطوات أعلاه لإنشاء أول مشروع في السجل.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead>
                <tr className="border-b border-[#1E222F] text-[#8E93A2]">
                  <th className="py-2 pe-3 font-semibold text-start">المشروع</th>
                  <th className="py-2 px-3 font-semibold text-start">الاستوديو</th>
                  <th className="py-2 px-3 font-semibold text-start">المزود</th>
                  <th className="py-2 px-3 font-semibold text-start">التصنيف الصوتي</th>
                  <th className="py-2 px-3 font-semibold text-start">الحالة</th>
                  <th className="py-2 ps-3 font-semibold text-end">التكلفة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#181C27]">
                {recentJobs.map((j) => (
                  <tr
                    key={j.jobId}
                    onClick={() => {
                      setActiveJob(j);
                      setStep(9);
                    }}
                    className="hover:bg-[#141824] cursor-pointer"
                  >
                    <td className="py-2.5 pe-3 font-semibold text-[#F5F2EB]">{j.title}</td>
                    <td className="py-2.5 px-3 text-[#B6B0A3]">
                      {j.studioType === 'zaffa'
                        ? 'الزفات'
                        : j.studioType === 'song'
                        ? 'الأغاني'
                        : 'الشيلات'}
                    </td>
                    <td className="py-2.5 px-3 text-[#B6B0A3]">{j.providerId}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[#D4A853]">
                      {j.actualClassification}
                    </td>
                    <td className="py-2.5 px-3 text-[#B6B0A3]">{j.status}</td>
                    <td className="py-2.5 ps-3 font-mono tabular-nums text-end text-[#F5F2EB]">
                      ${j.actualCostUsd.toFixed(2)} / est ${j.estimatedCostUsd.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
