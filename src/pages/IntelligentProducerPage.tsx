import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  Headphones,
  MessageSquare,
  Plus,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  deleteMusicRequestRecord,
  fetchGenerationResultsForRequest,
  fetchProducerPreviewsForRequest,
  fetchPromptVersionsForRequest,
  fetchUserMusicRequests,
  loadUserMusicPreferences,
  makeSafeId,
  saveMusicRequestRecord,
  saveProducerProductionBundle,
  saveUserMusicPreferences,
  selectProducerPreviewRecord,
  updateProducerPreviewRating,
} from '../services/firestoreService';
import {
  SavedGenerationPreviewRecord,
  SavedGenerationResultRecord,
  SavedMusicRequestRecord,
  SavedPromptVersionRecord,
  UserMusicPreferenceRecord,
} from '../types/sheelati';
import {
  ChatMessageClient,
  ComposedPrompt13Client,
  createDefaultClientSpec,
  getProducerAuthHeaders,
  InstrumentalReferenceAudioClient,
  Lyria4StudioEditPayloadClient,
  LyriaCapabilitiesClient,
  PHASE_LABEL_MAP_AR,
  PreparedRevisionPlanClient,
  PreviewSlotNumber,
  ProducerCatalogClient,
  ProducerJobClient,
  ProducerPreviewClient,
  ProducerResultClient,
  ProducerSpecClient,
  ProducerStage,
  ProductionPhaseStatus,
  QuickChoiceChipClient,
  RevisionActionId,
  STAGE_LABELS_AR,
} from '../components/producer/producerTypes';
import { ProducerChatPanel } from '../components/producer/ProducerChatPanel';
import { SpecReviewAndResultPanel } from '../components/producer/SpecReviewAndResultPanel';
import { MyWorksLibraryPanel } from '../components/producer/MyWorksLibraryPanel';
import { OccasionTemplatesStrip } from '../components/producer/OccasionTemplatesStrip';
import { AceStepHealthClient, AceStepStudioPanel } from '../components/producer/AceStepStudioPanel';
import { LyriaOccasionTemplate } from '../lib/lyriaOccasionTemplates';
import { consumeStudioHandoffSpec } from '../lib/studioToProducerBridge';

type MobileStudioStep = 'idea' | 'spec' | 'preview' | 'library';

interface IntelligentProducerPageProps {
  navigate: (to: string) => void;
}

const ORDERED_STAGES: ProducerStage[] = [
  'work_type',
  'lyrics',
  'musical_style',
  'rhythm_energy',
  'vocal_performance',
  'arrangement',
  'review',
];

const INITIAL_STAGE1_CHIPS: QuickChoiceChipClient[] = [
  { id: 'wt_shayla', labelAr: 'شيلة', value: 'أبي شيلة', field: 'workType' },
  { id: 'wt_song', labelAr: 'أغنية', value: 'أبي أغنية', field: 'workType' },
  { id: 'wt_zaffa', labelAr: 'زفة أفراح', value: 'أبي زفة أفراح', field: 'workType' },
  { id: 'wt_ardah_j', labelAr: 'عرضة جنوبية', value: 'أبي عرضة جنوبية', field: 'workType' },
  { id: 'wt_ardah_n', labelAr: 'عرضة نجدية', value: 'أبي عرضة نجدية', field: 'workType' },
  { id: 'wt_samri', labelAr: 'سامري', value: 'أبي سامري', field: 'workType' },
  { id: 'wt_sh_en', labelAr: 'شيلة حماسية', value: 'أبي شيلة حماسية', field: 'workType' },
  { id: 'wt_sh_pr', labelAr: 'شيلة مدح', value: 'أبي شيلة مدح', field: 'workType' },
  { id: 'wt_sh_nat', labelAr: 'شيلة وطنية', value: 'أبي شيلة وطنية', field: 'workType' },
  { id: 'wt_song_rom', labelAr: 'أغنية رومانسية', value: 'أبي أغنية رومانسية', field: 'workType' },
];

function createWelcomeMessage(pref?: UserMusicPreferenceRecord | null): ChatMessageClient {
  const prefNote =
    pref?.defaultDialect || (pref?.excludedInstruments && pref.excludedInstruments.length > 0)
      ? '\n\nاستعدتُ تفضيلاتك المحفوظة تلقائياً ويمكنك تعديلها في أي لحظة.'
      : '';
  return {
    id: `msg_welcome_${Date.now()}`,
    role: 'producer',
    text:
      'أهلاً بك في استوديو شيلتي الذكي.\n' +
      'تحدث معي وكأنك مع موزّع موسيقي في الاستوديو: ما نوع العمل الذي تود إنتاجه اليوم؟ يمكنك اختيار أحد الأزرار أو كتابة وصف كامل لعملك في رسالة واحدة.' +
      prefNote,
    timestamp: new Date().toISOString(),
    stage: 'work_type',
    chips: INITIAL_STAGE1_CHIPS,
  };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الملف المرفوع.'));
    reader.readAsDataURL(file);
  });
}

function mergePreviewBySlot(
  existing: ProducerPreviewClient[],
  incoming: ProducerPreviewClient
): ProducerPreviewClient[] {
  const poolKey = (p: ProducerPreviewClient) =>
    `${p.isMockTest ? 'mock' : 'real'}:${p.slotNumber}`;
  const map = new Map<string, ProducerPreviewClient>();
  for (const p of existing) {
    map.set(poolKey(p), {
      ...p,
      isSelected: incoming.isSelected ? false : p.isSelected,
    });
  }
  map.set(poolKey(incoming), incoming);

  const ordered: ProducerPreviewClient[] = [];
  for (const pool of ['real', 'mock'] as const) {
    for (const slot of [1, 2, 3] as PreviewSlotNumber[]) {
      const found = map.get(`${pool}:${slot}`);
      if (found) ordered.push(found);
    }
  }
  return ordered;
}

export const IntelligentProducerPage: React.FC<IntelligentProducerPageProps> = ({ navigate }) => {
  const { user } = useApp();

  const [capabilities, setCapabilities] = useState<LyriaCapabilitiesClient | null>(null);
  const [catalog, setCatalog] = useState<ProducerCatalogClient | null>(null);

  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [requestSavedInDb, setRequestSavedInDb] = useState(false);

  const [spec, setSpec] = useState<ProducerSpecClient>(() => createDefaultClientSpec());
  const [currentStage, setCurrentStage] = useState<ProducerStage>('work_type');
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [readyForReview, setReadyForReview] = useState(false);

  const [messages, setMessages] = useState<ChatMessageClient[]>(() => [createWelcomeMessage()]);
  const [composedPrompt, setComposedPrompt] = useState<ComposedPrompt13Client | null>(null);
  const [latestJob, setLatestJob] = useState<ProducerJobClient | null>(null);
  const [latestResult, setLatestResult] = useState<ProducerResultClient | null>(null);
  const [previews, setPreviews] = useState<ProducerPreviewClient[]>([]);
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
  const [pendingRevisionPlan, setPendingRevisionPlan] =
    useState<PreparedRevisionPlanClient | null>(null);
  const [lastRevisionNoticeAr, setLastRevisionNoticeAr] = useState<string | null>(null);

  // Live 6-stage lifecycle UI state + dev-only $0 Mock Test toggle + optional Lyria 4 instrumental reference
  const [isGenerating, setIsGenerating] = useState(false);
  const [livePhase, setLivePhase] = useState<ProductionPhaseStatus | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mockTestMode, setMockTestMode] = useState(false);
  const [instrumentalReference, setInstrumentalReference] =
    useState<InstrumentalReferenceAudioClient | null>(null);

  const [sideTab, setSideTab] = useState<'spec' | 'library'>('spec');
  const [mobileStep, setMobileStep] = useState<MobileStudioStep>('idea');
  const [selectedEngine, setSelectedEngine] = useState<'google_lyria_4' | 'ace_step_1_5'>('google_lyria_4');
  const [aceStepHealth, setAceStepHealth] = useState<AceStepHealthClient | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [templatesCollapsed, setTemplatesCollapsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Firestore library & taste memory
  const [userPreferences, setUserPreferences] = useState<UserMusicPreferenceRecord | null>(null);
  const [savedRequests, setSavedRequests] = useState<SavedMusicRequestRecord[]>([]);
  const [promptVersions, setPromptVersions] = useState<SavedPromptVersionRecord[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);

  const initializedPrefForUid = useRef<string | null>(null);
  const inFlightLockRef = useRef(false);

  const showNotice = useCallback((kind: 'success' | 'error', text: string) => {
    setNotice({ kind, text });
  }, []);

  // Elapsed timer while a generation flight is active
  useEffect(() => {
    if (!isGenerating) {
      setElapsedSec(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  // Load verified Lyria capabilities + Gulf catalog + Engine Settings from server
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const resp = await fetch('/api/producer/capabilities');
        if (!resp.ok) return;
        const data = await resp.json();
        if (!active || !data.ok) return;
        setCapabilities(data.capabilities);
        setCatalog(data.catalog);
        if (
          typeof data.capabilities?.mockModeEnabled === 'boolean' &&
          !data.capabilities?.paidGateEnabled
        ) {
          setMockTestMode(data.capabilities.mockModeEnabled);
        }
      } catch {
        // non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const refreshAceStepHealth = useCallback(async (live = false) => {
    try {
      const resp = await fetch(`/api/music-engine/providers${live ? '?live=1' : ''}`);
      if (!resp.ok) return;
      const json = await resp.json();
      if (json?.ok && Array.isArray(json.providers)) {
        const ace = json.providers.find((p: { providerId: string }) => p.providerId === 'ace_step_1_5');
        if (ace?.health) {
          setAceStepHealth(ace.health as AceStepHealthClient);
        }
      }
    } catch {
      // non-blocking
    }
  }, []);

  useEffect(() => {
    refreshAceStepHealth(false);
  }, [refreshAceStepHealth]);

  // Hydrate incoming handoff from the 3 classic 12-step studios (Shayla / Song / Zaffa)
  useEffect(() => {
    const handoff = consumeStudioHandoffSpec();
    if (!handoff) return;

    const incomingSpec = handoff.spec;
    const isReady = Boolean(incomingSpec.workType && incomingSpec.approvedLyrics.trim().length >= 8);
    const targetStage: ProducerStage = isReady ? 'review' : 'lyrics';
    const pronCount = incomingSpec.pronunciationRules?.length || 0;

    setSpec(incomingSpec);
    setCurrentStage(targetStage);
    setReadyForReview(isReady);
    setProgressPercent(isReady ? 100 : 65);
    setSideTab('spec');
    setMobileStep(isReady ? 'spec' : 'idea');
    setTemplatesCollapsed(true);
    setMessages([
      {
        id: `msg_handoff_${Date.now()}`,
        role: 'producer',
        text:
          `تم استلام مشروعك «${incomingSpec.title || 'عمل جديد'}» من ${handoff.sourceStudioLabelAr} بنجاح.\n` +
          (isReady
            ? `تم حفظ كلماتك المعتمدة حرفياً${
                pronCount > 0 ? ` مع ${pronCount} قواعد نطق مخصصة` : ''
              } ومطابقة جميع الإعدادات لمحرك Google Lyria 4. يمكنك مراجعة محرر النطق والتشكيل ثم بدء الإنتاج مباشرة.`
            : 'أضف أو اعتمد كلمات العمل هنا لنجهّز برومبت Google Lyria 4 ونبدأ الإنتاج.'),
        timestamp: new Date().toISOString(),
        stage: targetStage,
      },
    ]);
    showNotice(
      'success',
      `تم نقل مشروعك من ${handoff.sourceStudioLabelAr} إلى استوديو المنتج الذكي (Google Lyria 4).`
    );
  }, [showNotice]);

  const handleToggleMockTestMode = useCallback(
    async (enabled: boolean) => {
      setMockTestMode(enabled);
      if (!user) return;
      try {
        const headers = await getProducerAuthHeaders();
        const resp = await fetch('/api/producer/engine-settings', {
          method: 'POST',
          headers,
          body: JSON.stringify({ mockModeEnabled: enabled }),
        });
        const data = await resp.json();
        if (resp.ok && data.ok && data.capabilities) {
          setCapabilities(data.capabilities);
          setMockTestMode(Boolean(data.capabilities.mockModeEnabled));
          showNotice(
            'success',
            enabled
              ? 'تم تفعيل وضع الاختبار المجاني Mock QA ($0) في إعدادات محرك الإنتاج مع إبقاء Google Lyria 4 المدفوع مقفلاً.'
              : 'تم إيقاف وضع Mock QA والعودة إلى وضع الاستعداد الآمن ($0).'
          );
        }
      } catch {
        // local toggle already applied
      }
    },
    [user, showNotice]
  );

  const refreshLibrary = useCallback(async () => {
    if (!user) return;
    setLibraryLoading(true);
    try {
      const [prefs, reqs] = await Promise.all([
        loadUserMusicPreferences(user.uid).catch(() => null),
        fetchUserMusicRequests(user.uid).catch(() => []),
      ]);
      setUserPreferences(prefs);
      setSavedRequests(reqs);

      if (
        prefs &&
        initializedPrefForUid.current !== user.uid &&
        messages.length <= 1 &&
        !activeRequestId
      ) {
        initializedPrefForUid.current = user.uid;
        setSpec((prev) => ({
          ...prev,
          dialect: prev.dialect || prefs.defaultDialect,
          excludedInstruments:
            prev.excludedInstruments.length > 0
              ? prev.excludedInstruments
              : prefs.excludedInstruments || [],
          preferredFormat: prefs.preferredFormat || prev.preferredFormat,
        }));
        setMessages([createWelcomeMessage(prefs)]);
      }
    } finally {
      setLibraryLoading(false);
    }
  }, [user, messages.length, activeRequestId]);

  useEffect(() => {
    if (user) {
      refreshLibrary();
    } else {
      setUserPreferences(null);
      setSavedRequests([]);
      setPromptVersions([]);
    }
  }, [user?.uid]);

  const persistDraftIfSignedIn = useCallback(
    async (
      nextSpec: ProducerSpecClient,
      nextStage: ProducerStage,
      nextMessages: ChatMessageClient[],
      isReviewReady: boolean
    ) => {
      if (!user) return;
      const reqId = activeRequestId || makeSafeId('mreq');
      const isNew = !requestSavedInDb;
      try {
        await saveMusicRequestRecord(
          {
            requestId: reqId,
            ownerId: user.uid,
            title: nextSpec.title || 'عمل موسيقي جديد',
            workType: nextSpec.workType,
            musicalStyle: nextSpec.musicalStyle,
            dialect: nextSpec.dialect,
            rhythmEnergy: nextSpec.rhythmEnergy,
            bpmTarget: nextSpec.bpmTarget,
            vocalCharacter: nextSpec.vocalCharacter,
            vocalDelivery: nextSpec.vocalDelivery,
            arrangement: nextSpec.arrangement,
            includedInstruments: nextSpec.includedInstruments,
            excludedInstruments: nextSpec.excludedInstruments,
            approvedLyrics: nextSpec.approvedLyrics,
            durationSec: nextSpec.durationSec,
            preferredFormat: nextSpec.preferredFormat,
            stage: nextStage,
            status: isReviewReady ? 'review_ready' : 'drafting',
            specSnapshot: nextSpec as unknown as Record<string, unknown>,
            messagesSnapshot: nextMessages.slice(-30).map((m) => ({
              id: m.id,
              role: m.role,
              text: m.text,
              timestamp: m.timestamp,
              stage: m.stage,
            })),
          },
          isNew
        );
        if (!activeRequestId) setActiveRequestId(reqId);
        if (isNew) setRequestSavedInDb(true);
      } catch {
        // Silent background draft save failure
      }
    },
    [user, activeRequestId, requestSavedInDb]
  );

  // Send a user turn to the server-side Intelligent Producer
  const handleSendMessage = useCallback(
    async (text: string, directPatch?: Partial<ProducerSpecClient>) => {
      const clean = text.trim();
      if (!clean && !directPatch) return;

      setNotice(null);
      const userMsg: ChatMessageClient = {
        id: `msg_u_${Date.now()}`,
        role: 'user',
        text: clean || 'تحديث التفضيلات',
        timestamp: new Date().toISOString(),
        stage: currentStage,
      };
      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setBusy(true);

      try {
        const headers = await getProducerAuthHeaders();
        const resp = await fetch('/api/producer/chat', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            userMessage: clean,
            currentSpec: spec,
            history: nextHistory.slice(-10).map((m) => ({
              id: m.id,
              role: m.role,
              text: m.text,
              timestamp: m.timestamp,
              stage: m.stage,
            })),
            directFieldUpdate: directPatch,
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'تعذر التواصل مع المنتج الموسيقي.');
        }

        const turn = data.turn;
        const producerMsg: ChatMessageClient = {
          id: `msg_p_${Date.now()}`,
          role: 'producer',
          text: turn.replyAr,
          timestamp: new Date().toISOString(),
          stage: turn.nextStage,
          inferredFields: turn.inferredLabelsAr || [],
          chips: turn.chips || [],
        };

        const fullMessages = [...nextHistory, producerMsg];
        setSpec(turn.updatedSpec);
        setCurrentStage(turn.nextStage);
        setProgressPercent(turn.progressPercent ?? 0);
        setReadyForReview(Boolean(turn.readyForReview));
        setMessages(fullMessages);

        await persistDraftIfSignedIn(
          turn.updatedSpec,
          turn.nextStage,
          fullMessages,
          Boolean(turn.readyForReview)
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة رسالتك.';
        showNotice('error', msg);
      } finally {
        setBusy(false);
      }
    },
    [currentStage, messages, spec, persistDraftIfSignedIn, showNotice]
  );

  // Upload TXT or DOCX lyrics file
  const handleUploadLyricsFile = useCallback(
    async (file: File) => {
      setNotice(null);
      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith('.txt') && !lowerName.endsWith('.docx')) {
        showNotice('error', 'يرجى رفع ملف نصي بصيغة TXT أو مستند Word بصيغة DOCX فقط.');
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        showNotice('error', 'حجم الملف يتجاوز الحد المسموح به (2 ميجابايت).');
        return;
      }

      setBusy(true);
      try {
        let extractedText = '';
        if (lowerName.endsWith('.txt') && !user) {
          extractedText = (await file.text()).replace(/\r\n/g, '\n').trim().slice(0, 12000);
        } else {
          if (!user) {
            showNotice('error', 'يرجى تسجيل الدخول لرفع ملفات Word (DOCX) وتحليلها على الخادم.');
            return;
          }
          const base64Content = await fileToBase64(file);
          const headers = await getProducerAuthHeaders();
          const resp = await fetch('/api/producer/lyrics/upload', {
            method: 'POST',
            headers,
            body: JSON.stringify({ fileName: file.name, base64Content }),
          });
          const data = await resp.json();
          if (!resp.ok || !data.ok) {
            throw new Error(data.error || 'تعذر قراءة الملف المرفوع.');
          }
          extractedText = data.text;
        }

        if (!extractedText) {
          throw new Error('الملف فارغ أو لا يحتوي على كلمات.');
        }

        setSpec((prev) => ({
          ...prev,
          lyricsMode: 'ready',
          rawLyrics: extractedText,
          lyricsStatus: 'draft_awaiting_approval',
        }));
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_p_upload_${Date.now()}`,
            role: 'producer',
            text: `تم استخراج الكلمات من الملف (${file.name}) بنجاح. يمكنك مراجعتها أو تعديلها في الصندوق أدناه ثم الضغط على «اعتماد هذه الكلمات».`,
            timestamp: new Date().toISOString(),
            stage: 'lyrics',
          },
        ]);
        showNotice('success', 'تم تحميل الكلمات من الملف وهي جاهزة للمراجعة والاعتماد.');
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'تعذر قراءة الملف.');
      } finally {
        setBusy(false);
      }
    },
    [user, showNotice]
  );

  // Compose original Arabic lyrics via AI Producer
  const handleComposeAiLyrics = useCallback(
    async (brief: {
      topic: string;
      occasion: string;
      dialect: string;
      rhyme: string;
      emotion: string;
      customNames: string;
    }) => {
      setNotice(null);
      setBusy(true);
      try {
        const headers = await getProducerAuthHeaders();
        const resp = await fetch('/api/producer/lyrics/compose', {
          method: 'POST',
          headers,
          body: JSON.stringify({ currentSpec: spec, brief }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'تعذر تأليف الكلمات حالياً.');
        }

        const nextSpec: ProducerSpecClient = {
          ...spec,
          title: spec.title || data.titleSuggestion || spec.title,
          dialect: brief.dialect || data.dialectAr || spec.dialect,
          lyricsMode: 'ai_write',
          lyricsBrief: brief,
          rawLyrics: data.lyrics,
          lyricsStatus: 'draft_awaiting_approval',
        };
        setSpec(nextSpec);
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_p_ai_lyr_${Date.now()}`,
            role: 'producer',
            text: `ألّفتُ لك هذه الأبيات خصيصاً لعملك:\n\n${data.lyrics}\n\nراجعها وعدّل ما تشاء في المربع أدناه ثم اضغط «اعتماد هذه الكلمات» لنكمل تفاصيل الصوت والإيقاع.`,
            timestamp: new Date().toISOString(),
            stage: 'lyrics',
          },
        ]);
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'تعذر تأليف الكلمات.');
      } finally {
        setBusy(false);
      }
    },
    [spec, showNotice]
  );

  // Enhance user-provided lyrics
  const handleEnhanceLyrics = useCallback(
    async (rawLyrics: string, instructions: string) => {
      setNotice(null);
      setBusy(true);
      try {
        const headers = await getProducerAuthHeaders();
        const resp = await fetch('/api/producer/lyrics/enhance', {
          method: 'POST',
          headers,
          body: JSON.stringify({ currentSpec: spec, rawLyrics, instructions }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'تعذر تحسين الكلمات حالياً.');
        }

        setSpec((prev) => ({
          ...prev,
          lyricsMode: 'enhance',
          rawLyrics: data.enhancedLyrics,
          lyricsStatus: 'draft_awaiting_approval',
        }));
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_p_enh_lyr_${Date.now()}`,
            role: 'producer',
            text: `تم تحسين الكلمات للغناء (${data.notesAr || 'ضبط السلاسة والمقاطع'}):\n\n${data.enhancedLyrics}\n\nإذا ناسبتك، اضغط «اعتماد هذه الكلمات» للمتابعة.`,
            timestamp: new Date().toISOString(),
            stage: 'lyrics',
          },
        ]);
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'تعذر تحسين الكلمات.');
      } finally {
        setBusy(false);
      }
    },
    [spec, showNotice]
  );

  const handleApproveLyrics = useCallback(
    async (lyricsText: string) => {
      const clean = lyricsText.trim();
      if (!clean) return;
      await handleSendMessage('أعتمد هذه الكلمات كما هي لننتقل للخطوة التالية', {
        rawLyrics: clean,
        approvedLyrics: clean,
        lyricsStatus: 'approved',
      });
    },
    [handleSendMessage]
  );

  const handleUpdateSpecField = useCallback((patch: Partial<ProducerSpecClient>) => {
    setSpec((prev) => ({ ...prev, ...patch }));
  }, []);

  // Apply one-click Saudi / Gulf Lyria 4 occasion template ($0 spend)
  const handleApplyOccasionTemplate = useCallback(
    (template: LyriaOccasionTemplate) => {
      setSelectedTemplateId(template.id);
      setTemplatesCollapsed(true);
      setNotice(null);

      setSpec((prev) => {
        const hasLyrics = prev.approvedLyrics.trim().length >= 8;
        const nextSpec: ProducerSpecClient = {
          ...prev,
          ...template.specPatch,
          title: prev.title || template.titleAr,
          rawLyrics: prev.rawLyrics,
          approvedLyrics: prev.approvedLyrics,
          lyricsStatus: prev.lyricsStatus,
          pronunciationRules: prev.pronunciationRules || [],
        };
        const nextStage: ProducerStage = hasLyrics ? 'review' : 'lyrics';
        setCurrentStage(nextStage);
        setReadyForReview(hasLyrics);
        setProgressPercent(hasLyrics ? 100 : 70);
        if (hasLyrics) {
          setMobileStep('spec');
        }
        return nextSpec;
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `msg_tpl_${Date.now()}`,
          role: 'producer',
          text:
            `تم تطبيق قالب «${template.titleAr}» بنجاح مع ضبط كامل إعدادات Google Lyria 4 (${template.bpmLabelAr}، ${template.subtitleAr}).\n` +
            'الآن أضف كلماتك الجاهزة أو اطلب تأليف أبيات جديدة من أزرار الكلمات بالأسفل لتنتقل مباشرة للمراجعة والإنتاج.',
          timestamp: new Date().toISOString(),
          stage: 'lyrics',
          chips: [
            { id: 'lm_ready', labelAr: 'لدي كلمات جاهزة', value: 'لدي كلمات جاهزة', field: 'lyricsMode' },
            { id: 'lm_ai', labelAr: 'ألّف لي كلمات للمناسبة', value: 'ألّف لي كلمات للمناسبة', field: 'lyricsMode' },
            { id: 'lm_enh', labelAr: 'حسّن كلماتي', value: 'حسّن كلماتي', field: 'lyricsMode' },
          ],
        },
      ]);
      showNotice(
        'success',
        `تم تطبيق قالب «${template.titleAr}» بإعدادات Google Lyria 4 الجاهزة.`
      );
    },
    [showNotice]
  );

  // Persist a completed generation or revision bundle to Firestore (reusing musicRequests, promptVersions, generationJobs, generationResults, generationPreviews, audioAssets)
  const persistProductionBundle = useCallback(
    async (params: {
      reqId: string;
      isNewReq: boolean;
      targetSpec: ProducerSpecClient;
      prompt: ComposedPrompt13Client;
      job: ProducerJobClient;
      result: ProducerResultClient;
      preview: ProducerPreviewClient;
    }) => {
      if (!user) return;
      const finalStatus =
        params.job.status === 'completed'
          ? 'completed'
          : params.job.status === 'failed'
          ? 'failed'
          : 'awaiting_lyria_activation';

      await saveProducerProductionBundle({
        ownerId: user.uid,
        isNewRequest: params.isNewReq,
        musicRequest: {
          requestId: params.reqId,
          ownerId: user.uid,
          title: params.targetSpec.title || 'عمل موسيقي جديد',
          workType: params.targetSpec.workType,
          musicalStyle: params.targetSpec.musicalStyle,
          dialect: params.targetSpec.dialect,
          rhythmEnergy: params.targetSpec.rhythmEnergy,
          bpmTarget: params.targetSpec.bpmTarget,
          vocalCharacter: params.targetSpec.vocalCharacter,
          vocalDelivery: params.targetSpec.vocalDelivery,
          arrangement: params.targetSpec.arrangement,
          includedInstruments: params.targetSpec.includedInstruments,
          excludedInstruments: params.targetSpec.excludedInstruments,
          approvedLyrics: params.targetSpec.approvedLyrics,
          durationSec: params.targetSpec.durationSec,
          preferredFormat: params.targetSpec.preferredFormat,
          stage: 'completed',
          status: finalStatus,
          latestSummaryAr: params.prompt.summaryAr,
          specSnapshot: params.targetSpec as unknown as Record<string, unknown>,
          messagesSnapshot: messages.slice(-30).map((m) => ({
            id: m.id,
            role: m.role,
            text: m.text,
            timestamp: m.timestamp,
            stage: m.stage,
          })),
        },
        promptVersion: {
          versionId: params.prompt.versionId,
          ownerId: user.uid,
          musicRequestId: params.reqId,
          versionNumber: params.prompt.versionNumber,
          targetModel: params.prompt.targetModel,
          fullPromptEn: params.prompt.fullPromptEn,
          summaryAr: params.prompt.summaryAr,
          reasonAr: params.prompt.reasonAr,
          composedBy: params.prompt.composedBy,
          lyricsPreservedVerbatim: params.prompt.lyricsPreservedVerbatim,
          sections: params.prompt.sections as unknown as Record<string, string>,
        },
        job: {
          jobId: params.job.jobId,
          modelId: params.job.modelId,
          status: params.job.status,
          phaseStatus: params.job.phaseStatus,
          previewSlot: params.job.previewSlot,
          previewId: params.preview.previewId,
          isMockTest: params.job.isMockTest,
          providerFallbackUsed: params.job.providerFallbackUsed,
          userApproved: params.job.userApproved,
          paidGateEnabled: params.job.paidGateEnabled,
          estimatedCostUsd: params.job.estimatedCostUsd,
          actualCostUsd: params.job.actualCostUsd,
          statusMessageAr: params.job.statusMessageAr,
          errorMessage: params.job.errorMessage,
        },
        result: {
          resultId: params.result.resultId,
          ownerId: user.uid,
          musicRequestId: params.reqId,
          jobId: params.job.jobId,
          promptVersionId: params.prompt.versionId,
          previewId: params.preview.previewId,
          previewSlot: params.result.previewSlot,
          modelId: params.result.modelId,
          status: params.result.status,
          providerInteractionId: params.result.providerInteractionId,
          sungLyricsTranscript: params.result.sungLyricsTranscript,
          audioAssetId: params.result.audioAssetId,
          mimeType: params.result.mimeType,
          durationSec: params.result.durationSec,
          byteSize: params.result.byteSize,
          isTrueLyriaAudio: params.result.isTrueLyriaAudio,
          isMockTest: params.result.isMockTest,
          providerFallbackUsed: params.result.providerFallbackUsed,
          explanationAr: params.result.explanationAr,
        },
        preview: {
          previewId: params.preview.previewId,
          ownerId: user.uid,
          musicRequestId: params.reqId,
          jobId: params.job.jobId,
          promptVersionId: params.prompt.versionId,
          promptVersionNumber: params.preview.promptVersionNumber,
          slotNumber: params.preview.slotNumber,
          variant: params.preview.variant,
          title: params.preview.title,
          musicalStyle: params.preview.musicalStyle,
          dialect: params.preview.dialect,
          providerId: 'google_lyria',
          providerModel: params.preview.providerModel,
          engineMode: params.preview.isMockTest ? 'hybrid_demo' : 'real_ai',
          isTrueSinging: params.preview.isTrueLyriaAudio,
          isTrueLyriaAudio: params.preview.isTrueLyriaAudio,
          isMockTest: params.preview.isMockTest,
          assetId: params.preview.audioAssetId,
          audioUrl: params.preview.audioUrl,
          mimeType: params.preview.mimeType,
          durationSec: params.preview.durationSec,
          byteSize: params.preview.byteSize,
          estimatedCostUsd: params.job.actualCostUsd,
          status: params.preview.generationStatus,
          phaseStatus: params.preview.phaseStatus,
          providerInteractionId: params.preview.providerInteractionId,
          sungLyricsTranscript: params.preview.sungLyricsTranscript,
          rating: params.preview.rating,
          isSelected: params.preview.isSelected,
          explanationAr: params.preview.explanationAr,
        },
      });
      setRequestSavedInDb(true);
    },
    [user, messages]
  );

  // Start Approved Production (with duplicate-click protection & idempotency key)
  const handleApproveAndGenerate = useCallback(
    async (explicitSlot?: PreviewSlotNumber, simulateFailure?: boolean) => {
      if (!user) {
        navigate('/auth');
        return;
      }
      if (!spec.workType || !spec.approvedLyrics.trim()) {
        showNotice('error', 'يرجى تحديد نوع العمل واعتماد الكلمات قبل بدء الإنتاج.');
        return;
      }
      if (inFlightLockRef.current) return;
      inFlightLockRef.current = true;

      setNotice(null);
      setBusy(true);
      setIsGenerating(true);
      setLivePhase('sending_request');
      setMobileStep('preview');

      const reqId = activeRequestId || makeSafeId('mreq');
      const isNewReq = !requestSavedInDb;
      const highestKnownVersion = Math.max(
        composedPrompt?.versionNumber || 0,
        ...previews.map((p) => p.promptVersionNumber || 0),
        0
      );
      const nextVersionNumber = highestKnownVersion + 1;
      const idempotencyKey = makeSafeId('idem');
      const useMockMode = Boolean(
        mockTestMode && capabilities?.mockTestModeAllowed && !capabilities.paidGateEnabled
      );

      // Show smooth phase progression while awaiting server response
      const t1 = window.setTimeout(() => setLivePhase('generating_music'), 400);
      const t2 = window.setTimeout(() => setLivePhase('preparing_audio'), 1400);

      try {
        const headers = await getProducerAuthHeaders();
        const resp = await fetch('/api/producer/generate', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            musicRequestId: reqId,
            spec,
            userApproved: true,
            versionNumber: nextVersionNumber,
            targetModel: capabilities?.activeModel || 'lyria-4',
            previewSlot: explicitSlot,
            idempotencyKey,
            instrumentalReferenceAudio:
              instrumentalReference && instrumentalReference.confirmedInstrumentalOnly
                ? {
                    base64: instrumentalReference.base64,
                    mimeType: instrumentalReference.mimeType,
                    fileName: instrumentalReference.fileName,
                    referenceMode: instrumentalReference.referenceMode,
                    confirmedInstrumentalOnly: true,
                  }
                : undefined,
            allowFallbackToLyria35: false,
            mockTestMode: useMockMode,
            mockSimulateFailure: Boolean(useMockMode && simulateFailure),
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'تعذر تنفيذ طلب الإنتاج حالياً.');
        }

        // Immediately refresh capabilities so One-Time Test auto-lock (1/1 consumed) updates in UI
        fetch('/api/producer/capabilities')
          .then((r) => r.json())
          .then((capJson) => {
            if (capJson?.ok && capJson.capabilities) setCapabilities(capJson.capabilities);
          })
          .catch(() => undefined);

        const nextPrompt: ComposedPrompt13Client = data.composedPrompt;
        const nextJob: ProducerJobClient = data.job;
        const nextResult: ProducerResultClient = data.result;
        const nextPreview: ProducerPreviewClient = data.preview;

        setComposedPrompt(nextPrompt);
        setLatestJob(nextJob);
        setLatestResult(nextResult);
        setPreviews((prev) => mergePreviewBySlot(prev, nextPreview));
        setActivePreviewId(nextPreview.previewId);
        setLivePhase(nextJob.phaseStatus);
        setLastRevisionNoticeAr(null);
        setPendingRevisionPlan(null);
        setActiveRequestId(reqId);
        setCurrentStage('completed');
        setProgressPercent(100);

        await persistProductionBundle({
          reqId,
          isNewReq,
          targetSpec: spec,
          prompt: nextPrompt,
          job: nextJob,
          result: nextResult,
          preview: nextPreview,
        });

        await saveUserMusicPreferences(user.uid, {
          defaultDialect: spec.dialect,
          preferredWorkTypes: Array.from(
            new Set(
              [spec.workType, ...(userPreferences?.preferredWorkTypes || [])].filter(
                Boolean
              ) as string[]
            )
          ).slice(0, 6),
          preferredStyles: Array.from(
            new Set(
              [spec.musicalStyle, ...(userPreferences?.preferredStyles || [])].filter(
                Boolean
              ) as string[]
            )
          ).slice(0, 6),
          preferredVocalCharacter: spec.vocalCharacter,
          excludedInstruments: spec.excludedInstruments,
          preferredFormat: spec.preferredFormat,
        }).catch(() => undefined);

        const [updatedReqs, updatedVersions] = await Promise.all([
          fetchUserMusicRequests(user.uid).catch(() => savedRequests),
          fetchPromptVersionsForRequest(user.uid, reqId).catch(() => promptVersions),
        ]);
        setSavedRequests(updatedReqs);
        setPromptVersions(updatedVersions);

        setMessages((prev) => [
          ...prev,
          {
            id: `msg_p_done_${Date.now()}`,
            role: 'producer',
            text: nextJob.statusMessageAr,
            timestamp: new Date().toISOString(),
            stage: 'completed',
          },
        ]);

        showNotice(
          nextJob.status === 'failed' ? 'error' : 'success',
          nextJob.status === 'failed'
            ? nextJob.errorMessage || nextJob.statusMessageAr
            : nextResult.isTrueLyriaAudio
            ? `اكتمل إنتاج المعاينة الحقيقية رقم ${nextPreview.slotNumber} عبر ${nextResult.modelId} وهي جاهزة للاستماع.`
            : nextResult.isMockTest
            ? `تم اختبار تدفق الواجهة وحالات النظام في وضع Mock للخانة ${nextPreview.slotNumber} ($0 — بدون توليد صوت اصطناعي، ولم يتم إنتاج الأغنية بعد).`
            : 'تم اعتماد المواصفات وحفظ الطلب والبرومبت بحالة بانتظار تفعيل محرك الغناء دون أي تكلفة.'
        );
      } catch (err) {
        setLivePhase('failed');
        showNotice('error', err instanceof Error ? err.message : 'تعذر اعتماد وحفظ الطلب.');
      } finally {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        setIsGenerating(false);
        setBusy(false);
        inFlightLockRef.current = false;
      }
    },
    [
      user,
      navigate,
      spec,
      activeRequestId,
      requestSavedInDb,
      composedPrompt,
      previews,
      capabilities,
      mockTestMode,
      instrumentalReference,
      persistProductionBundle,
      userPreferences,
      savedRequests,
      promptVersions,
      showNotice,
    ]
  );

  // Execute Google Lyria 4 Multi-Turn Studio Edit (Inpaint / Extend / Stem Edit / Targeted Lyric Edit)
  const handleRunLyria4Edit = useCallback(
    async (payload: Lyria4StudioEditPayloadClient) => {
      if (!user) {
        navigate('/auth');
        return;
      }
      if (inFlightLockRef.current) return;
      inFlightLockRef.current = true;

      const reqId = activeRequestId || makeSafeId('mreq');
      const isNewReq = !requestSavedInDb;
      const highestKnownVersion = Math.max(
        composedPrompt?.versionNumber || 0,
        ...previews.map((p) => p.promptVersionNumber || 0),
        1
      );
      const nextVersionNumber = highestKnownVersion + 1;
      const idempotencyKey = makeSafeId('idem_l4edit');
      const useMockMode = Boolean(
        mockTestMode && capabilities?.mockTestModeAllowed && !capabilities.paidGateEnabled
      );

      setNotice(null);
      setBusy(true);
      setIsGenerating(true);
      setLivePhase('sending_request');
      setMobileStep('preview');

      const t1 = window.setTimeout(() => setLivePhase('generating_music'), 400);
      const t2 = window.setTimeout(() => setLivePhase('preparing_audio'), 1400);

      try {
        const headers = await getProducerAuthHeaders();
        const resp = await fetch('/api/producer/lyria4/edit', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            musicRequestId: reqId,
            spec,
            userApproved: true,
            versionNumber: nextVersionNumber,
            previousInteractionId: payload.previousInteractionId,
            operation: payload.operation,
            startSec: payload.startSec,
            endSec: payload.endSec,
            extendDirection: payload.extendDirection,
            stemAction: payload.stemAction,
            targetStem: payload.targetStem,
            instructionAr: payload.instructionAr,
            updatedLyrics: payload.updatedLyrics,
            previewSlot: payload.previewSlot,
            idempotencyKey,
            mockTestMode: useMockMode,
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'تعذر تنفيذ التعديل متعدد الأدوار على Google Lyria 4.');
        }

        fetch('/api/producer/capabilities')
          .then((r) => r.json())
          .then((capJson) => {
            if (capJson?.ok && capJson.capabilities) setCapabilities(capJson.capabilities);
          })
          .catch(() => undefined);

        const nextPrompt: ComposedPrompt13Client = data.composedPrompt;
        const nextJob: ProducerJobClient = data.job;
        const nextResult: ProducerResultClient = data.result;
        const nextPreview: ProducerPreviewClient = data.preview;

        setComposedPrompt(nextPrompt);
        setLatestJob(nextJob);
        setLatestResult(nextResult);
        setPreviews((prev) => mergePreviewBySlot(prev, nextPreview));
        setActivePreviewId(nextPreview.previewId);
        setLivePhase(nextJob.phaseStatus);
        setLastRevisionNoticeAr(
          `تعديل Google Lyria 4 متعدد الأدوار: ${data.labelAr || payload.operation}`
        );

        await persistProductionBundle({
          reqId,
          isNewReq,
          targetSpec: spec,
          prompt: nextPrompt,
          job: nextJob,
          result: nextResult,
          preview: nextPreview,
        });

        const [updatedReqs, updatedVersions] = await Promise.all([
          fetchUserMusicRequests(user.uid).catch(() => savedRequests),
          fetchPromptVersionsForRequest(user.uid, reqId).catch(() => promptVersions),
        ]);
        setSavedRequests(updatedReqs);
        setPromptVersions(updatedVersions);

        showNotice(
          nextJob.status === 'failed' ? 'error' : 'success',
          nextJob.status === 'failed'
            ? nextJob.errorMessage || nextJob.statusMessageAr
            : `تم تنفيذ «${data.labelAr || 'التعديل الصوتي'}» عبر Google Lyria 4 وحفظه في المعاينة ${payload.previewSlot}.`
        );
      } catch (err) {
        setLivePhase('failed');
        showNotice(
          'error',
          err instanceof Error ? err.message : 'تعذر تنفيذ التعديل الصوتي على Google Lyria 4.'
        );
      } finally {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        setIsGenerating(false);
        setBusy(false);
        inFlightLockRef.current = false;
      }
    },
    [
      user,
      navigate,
      activeRequestId,
      requestSavedInDb,
      composedPrompt,
      previews,
      mockTestMode,
      capabilities,
      spec,
      persistProductionBundle,
      savedRequests,
      promptVersions,
      showNotice,
    ]
  );

  // Poll job status from server without triggering a new generation (disconnect recovery)
  const handleRefreshJobStatus = useCallback(async () => {
    if (!user || !latestJob) return;
    try {
      const headers = await getProducerAuthHeaders();
      const resp = await fetch(`/api/producer/jobs/${encodeURIComponent(latestJob.jobId)}`, {
        headers,
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'تعذر استعادة حالة العملية.');
      }
      if (data.job) {
        setLatestJob(data.job);
        setLivePhase(data.job.phaseStatus);
      }
      if (data.result) setLatestResult(data.result);
      if (data.preview) {
        setPreviews((prev) => mergePreviewBySlot(prev, data.preview));
        setActivePreviewId(data.preview.previewId);
      }
      showNotice('success', `حالة الطلب المحدّثة: ${PHASE_LABEL_MAP_AR[data.job.phaseStatus as ProductionPhaseStatus] || data.job.status}`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'تعذر تحديث الحالة.');
    }
  }, [user, latestJob, showNotice]);

  // Select one of the up-to-3 preview slots
  const handleSelectPreviewSlot = useCallback(
    (preview: ProducerPreviewClient) => {
      setActivePreviewId(preview.previewId);
      setPreviews((prev) =>
        prev.map((p) => ({ ...p, isSelected: p.previewId === preview.previewId }))
      );

      if (!user) return;
      (async () => {
        try {
          const headers = await getProducerAuthHeaders();
          await fetch(`/api/producer/previews/${encodeURIComponent(preview.previewId)}/select`, {
            method: 'POST',
            headers,
          });
          await selectProducerPreviewRecord(
            preview.previewId,
            previews.map((p) => p.previewId)
          ).catch(() => undefined);
        } catch {
          // non-blocking
        }
      })();
    },
    [user, previews]
  );

  // Rate preview 1..5 stars (persisted on server & Firestore)
  const handleRatePreview = useCallback(
    async (previewId: string, rating: number) => {
      setPreviews((prev) =>
        prev.map((p) => (p.previewId === previewId ? { ...p, rating } : p))
      );
      if (!user) return;
      try {
        const headers = await getProducerAuthHeaders();
        await fetch(`/api/producer/previews/${encodeURIComponent(previewId)}/rate`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ rating }),
        });
        await updateProducerPreviewRating(previewId, rating).catch(() => undefined);
        showNotice('success', `تم حفظ تقييمك (${rating} من 5 نجوم) لهذه المعاينة.`);
      } catch {
        // non-blocking
      }
    },
    [user, showNotice]
  );

  // Step 1 of Post-Listen Revision: Prepare new spec + prompt version WITHOUT launching generation
  const handlePrepareRevision = useCallback(
    async (actionId: RevisionActionId, customNoteAr?: string, targetMusicalStyle?: string) => {
      if (!user) {
        navigate('/auth');
        return;
      }
      setNotice(null);
      setBusy(true);
      const nextVersionNumber =
        Math.max(
          composedPrompt?.versionNumber || 0,
          ...previews.map((p) => p.promptVersionNumber || 0),
          1
        ) + 1;
      const activePrev =
        previews.find((p) => p.previewId === activePreviewId) || previews[0];

      try {
        const headers = await getProducerAuthHeaders();
        const resp = await fetch('/api/producer/revise/prepare', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            currentSpec: spec,
            actionId,
            customNoteAr,
            targetMusicalStyle,
            nextVersionNumber,
            targetModel: capabilities?.activeModel || 'lyria-4',
            previousInteractionId:
              activePrev?.providerInteractionId || latestResult?.providerInteractionId,
            mockTestMode: Boolean(
              mockTestMode && capabilities?.mockTestModeAllowed && !capabilities.paidGateEnabled
            ),
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'تعذر تجهيز معاينة التعديل.');
        }

        setPendingRevisionPlan({
          ...data.plan,
          customNoteAr,
          targetMusicalStyle,
        });
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'تعذر تجهيز التعديل.');
      } finally {
        setBusy(false);
      }
    },
    [
      user,
      navigate,
      composedPrompt,
      previews,
      activePreviewId,
      spec,
      capabilities,
      latestResult,
      mockTestMode,
      showNotice,
    ]
  );

  // Step 2 of Post-Listen Revision: Execute ONLY after explicit user confirmation
  const handleConfirmPreparedRevision = useCallback(
    async (targetSlot: PreviewSlotNumber) => {
      if (!user || !pendingRevisionPlan) return;
      if (inFlightLockRef.current) return;
      inFlightLockRef.current = true;

      const reqId = activeRequestId || makeSafeId('mreq');
      const isNewReq = !requestSavedInDb;
      const idempotencyKey = makeSafeId('idem_rev');
      const activePrev =
        previews.find((p) => p.previewId === activePreviewId) || previews[0];

      setNotice(null);
      setBusy(true);
      setIsGenerating(true);
      setLivePhase('sending_request');

      const t1 = window.setTimeout(() => setLivePhase('generating_music'), 400);
      const t2 = window.setTimeout(() => setLivePhase('preparing_audio'), 1400);

      try {
        const headers = await getProducerAuthHeaders();
        const resp = await fetch('/api/producer/revise', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            musicRequestId: reqId,
            currentSpec: spec,
            actionId: pendingRevisionPlan.actionId,
            customNoteAr: pendingRevisionPlan.customNoteAr,
            targetMusicalStyle: pendingRevisionPlan.targetMusicalStyle,
            nextVersionNumber: pendingRevisionPlan.composedPrompt.versionNumber,
            targetModel: capabilities?.activeModel || 'lyria-4',
            previousInteractionId:
              activePrev?.providerInteractionId || latestResult?.providerInteractionId,
            userApproved: true,
            previewSlot: targetSlot,
            idempotencyKey,
            allowFallbackToLyria35: false,
            mockTestMode: Boolean(
              mockTestMode && capabilities?.mockTestModeAllowed && !capabilities.paidGateEnabled
            ),
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'تعذر تنفيذ التعديل المطلوب.');
        }

        const rev = data.revision;
        setSpec(rev.updatedSpec);
        setComposedPrompt(rev.composedPrompt);
        setLatestJob(rev.job);
        setLatestResult(rev.result);
        setPreviews((prev) => mergePreviewBySlot(prev, rev.preview));
        setActivePreviewId(rev.preview.previewId);
        setLivePhase(rev.job.phaseStatus);
        setPendingRevisionPlan(null);
        setLastRevisionNoticeAr(`${rev.actionLabelAr}: ${rev.capabilityExplanationAr}`);

        await persistProductionBundle({
          reqId,
          isNewReq,
          targetSpec: rev.updatedSpec,
          prompt: rev.composedPrompt,
          job: rev.job,
          result: rev.result,
          preview: rev.preview,
        });

        const [updatedReqs, updatedVersions] = await Promise.all([
          fetchUserMusicRequests(user.uid).catch(() => savedRequests),
          fetchPromptVersionsForRequest(user.uid, reqId).catch(() => promptVersions),
        ]);
        setSavedRequests(updatedReqs);
        setPromptVersions(updatedVersions);

        showNotice(
          'success',
          `تم إنتاج النسخة v${rev.composedPrompt.versionNumber} (${rev.actionLabelAr}) في خانة المعاينة ${targetSlot} مع الحفاظ على المعاينات السابقة.`
        );
      } catch (err) {
        setLivePhase('failed');
        showNotice('error', err instanceof Error ? err.message : 'تعذر تطبيق التعديل.');
      } finally {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        setIsGenerating(false);
        setBusy(false);
        inFlightLockRef.current = false;
      }
    },
    [
      user,
      pendingRevisionPlan,
      activeRequestId,
      requestSavedInDb,
      previews,
      activePreviewId,
      spec,
      capabilities,
      latestResult,
      mockTestMode,
      persistProductionBundle,
      savedRequests,
      promptVersions,
      showNotice,
    ]
  );

  // Resume a saved request + its previews from Firestore Library
  const handleSelectRequest = useCallback(
    async (req: SavedMusicRequestRecord) => {
      if (!user) return;
      setNotice(null);
      setActiveRequestId(req.requestId);
      setRequestSavedInDb(true);
      setPendingRevisionPlan(null);

      const restoredSpec: ProducerSpecClient = {
        ...createDefaultClientSpec(),
        ...((req.specSnapshot || {}) as Partial<ProducerSpecClient>),
        title: req.title || '',
        workType: req.workType,
        musicalStyle: req.musicalStyle,
        dialect: req.dialect,
        rhythmEnergy: req.rhythmEnergy,
        bpmTarget: req.bpmTarget,
        vocalCharacter: req.vocalCharacter,
        vocalDelivery: req.vocalDelivery,
        arrangement: req.arrangement,
        includedInstruments: req.includedInstruments || [],
        excludedInstruments: req.excludedInstruments || [],
        approvedLyrics: req.approvedLyrics || '',
        rawLyrics: req.approvedLyrics || '',
        lyricsStatus: req.approvedLyrics ? 'approved' : 'missing',
        durationSec: req.durationSec || 120,
        preferredFormat: req.preferredFormat || 'mp3',
      };
      setSpec(restoredSpec);

      const restoredStage = (req.stage as ProducerStage) || 'work_type';
      setCurrentStage(restoredStage);
      setReadyForReview(Boolean(restoredSpec.workType && restoredSpec.approvedLyrics.trim()));
      setProgressPercent(restoredStage === 'completed' || restoredStage === 'review' ? 100 : 60);

      if (req.messagesSnapshot && req.messagesSnapshot.length > 0) {
        setMessages(
          req.messagesSnapshot.map((m, idx) => ({
            id: typeof m.id === 'string' && m.id ? m.id : `restored_${idx}`,
            role: m.role === 'user' ? 'user' : 'producer',
            text: typeof m.text === 'string' ? m.text : '',
            timestamp:
              typeof m.timestamp === 'string' ? m.timestamp : new Date().toISOString(),
            stage: typeof m.stage === 'string' ? (m.stage as ProducerStage) : undefined,
          }))
        );
      } else {
        setMessages([createWelcomeMessage(userPreferences)]);
      }

      let restoredHasPreviews = false;
      try {
        const [versions, results, savedPrevs] = await Promise.all([
          fetchPromptVersionsForRequest(user.uid, req.requestId).catch(() => []),
          fetchGenerationResultsForRequest(user.uid, req.requestId).catch(() => []),
          fetchProducerPreviewsForRequest(user.uid, req.requestId).catch(() => []),
        ]);
        restoredHasPreviews = savedPrevs.length > 0;
        setPromptVersions(versions);

        if (versions[0]) {
          const pv = versions[0];
          setComposedPrompt({
            versionId: pv.versionId,
            versionNumber: pv.versionNumber,
            targetModel: pv.targetModel,
            sections: (pv.sections as unknown as ComposedPrompt13Client['sections']) || {
              musicGenre: '',
              regionalMusicalIdentity: '',
              vocalCharacteristics: '',
              arabicDialectAndPronunciation: '',
              rhythmAndTempo: '',
              instrumentation: '',
              musicalArrangement: '',
              songStructure: '',
              energyAndEmotion: '',
              vocalDelivery: '',
              productionQuality: '',
              exactLyrics: req.approvedLyrics || '',
              negativeInstructions: '',
            },
            fullPromptEn: pv.fullPromptEn,
            summaryAr: pv.summaryAr,
            negativeRulesList: [],
            lyricsPreservedVerbatim: Boolean(pv.lyricsPreservedVerbatim),
            composedBy: pv.composedBy || 'deterministic_gulf_composer',
            reasonAr: pv.reasonAr || 'نسخة محفوظة',
            createdAt: new Date().toISOString(),
          });
        } else {
          setComposedPrompt(null);
        }

        if (savedPrevs.length > 0) {
          const mappedPrevs: ProducerPreviewClient[] = savedPrevs.map(
            (p: SavedGenerationPreviewRecord) => ({
              previewId: p.previewId,
              musicRequestId: p.musicRequestId,
              ownerId: p.ownerId,
              jobId: p.jobId,
              promptVersionId: p.promptVersionId,
              promptVersionNumber: p.promptVersionNumber || 1,
              slotNumber: (p.slotNumber === 2 ? 2 : p.slotNumber === 3 ? 3 : 1) as PreviewSlotNumber,
              variant: p.variant,
              title: p.title || req.title,
              musicalStyle: p.musicalStyle || req.musicalStyle,
              dialect: p.dialect || req.dialect,
              providerModel: p.providerModel || (p.isMockTest ? 'mock-ui-state-only' : 'lyria-4'),
              displayProviderLabelAr: p.isMockTest
                ? 'وضع اختبار الواجهات وحالات النظام (Mock — بدون صوت)'
                : p.isTrueLyriaAudio
                ? `Google Lyria (${p.providerModel || 'lyria-4'})`
                : 'وضع الاستعداد الآمن — بانتظار تفعيل محرك الغناء',
              generationStatus:
                p.status === 'ready' && p.isTrueLyriaAudio && !p.isMockTest
                  ? 'ready'
                  : p.status === 'failed'
                  ? 'failed'
                  : 'awaiting_lyria_activation',
              lifecycleStatus:
                p.status === 'ready' && p.isTrueLyriaAudio && !p.isMockTest
                  ? 'completed'
                  : p.status === 'failed'
                  ? 'failed'
                  : 'pending',
              phaseStatus:
                p.status === 'ready' && p.isTrueLyriaAudio && !p.isMockTest
                  ? 'completed'
                  : p.status === 'failed'
                  ? 'failed'
                  : 'ready',
              audioAssetId: p.isTrueLyriaAudio && !p.isMockTest ? p.assetId : undefined,
              audioUrl:
                p.isTrueLyriaAudio && !p.isMockTest
                  ? p.audioUrl || (p.assetId ? `/api/producer/assets/${p.assetId}` : undefined)
                  : undefined,
              mimeType:
                p.isTrueLyriaAudio && !p.isMockTest
                  ? (p.mimeType as 'audio/mpeg' | 'audio/wav' | undefined)
                  : undefined,
              durationSec: p.isTrueLyriaAudio && !p.isMockTest ? p.durationSec : undefined,
              byteSize: p.isTrueLyriaAudio && !p.isMockTest ? p.byteSize : undefined,
              isTrueLyriaAudio: Boolean(p.isTrueLyriaAudio && !p.isMockTest),
              isMockTest: Boolean(p.isMockTest),
              countsTowardRealQuota: Boolean(p.isTrueLyriaAudio && !p.isMockTest),
              mockTestFileName: undefined,
              providerInteractionId: p.providerInteractionId,
              sungLyricsTranscript: p.sungLyricsTranscript,
              rating: p.rating,
              isSelected: Boolean(p.isSelected),
              explanationAr: p.explanationAr || '',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            })
          );
          setPreviews(mappedPrevs);
          const selected = mappedPrevs.find((p) => p.isSelected) || mappedPrevs[0];
          setActivePreviewId(selected?.previewId || null);
        } else {
          setPreviews([]);
          setActivePreviewId(null);
        }

        if (results[0]) {
          const r: SavedGenerationResultRecord = results[0];
          const explanationText =
            r.explanationAr ||
            'الطلب والبرومبت جاهزان للتشغيل الفعلي عبر Google Lyria فور تفعيل التوليد المدفوع.';
          const phaseStatus: ProductionPhaseStatus =
            r.status === 'ready' ? 'completed' : r.status === 'failed' ? 'failed' : 'ready';
          setLatestResult({
            resultId: r.resultId,
            jobId: r.jobId,
            previewId: r.previewId,
            previewSlot: r.previewSlot || 1,
            musicRequestId: r.musicRequestId,
            promptVersionId: r.promptVersionId,
            ownerId: r.ownerId,
            modelId: r.modelId,
            status: r.status,
            providerInteractionId: r.providerInteractionId,
            sungLyricsTranscript: r.sungLyricsTranscript,
            audioAssetId: r.audioAssetId,
            audioStreamUrl: r.audioAssetId ? `/api/producer/assets/${r.audioAssetId}` : undefined,
            mimeType: r.mimeType as 'audio/mpeg' | 'audio/wav' | undefined,
            durationSec: r.durationSec,
            byteSize: r.byteSize,
            isTrueLyriaAudio: Boolean(r.isTrueLyriaAudio),
            isMockTest: Boolean(r.isMockTest),
            providerFallbackUsed: Boolean(r.providerFallbackUsed),
            explanationAr: explanationText,
            createdAt: new Date().toISOString(),
          });
          setLatestJob({
            jobId: r.jobId,
            musicRequestId: r.musicRequestId,
            promptVersionId: r.promptVersionId,
            ownerId: r.ownerId,
            providerId: r.isMockTest ? 'mock_lyria_qa_harness' : 'google_lyria',
            modelId: r.modelId,
            status:
              r.status === 'ready'
                ? 'completed'
                : r.status === 'failed'
                ? 'failed'
                : 'awaiting_lyria_activation',
            phaseStatus,
            phaseLabelAr: PHASE_LABEL_MAP_AR[phaseStatus],
            previewSlot: r.previewSlot || 1,
            previewId: r.previewId,
            isMockTest: Boolean(r.isMockTest),
            countsTowardRealQuota: !r.isMockTest,
            providerFallbackUsed: Boolean(r.providerFallbackUsed),
            userApproved: true,
            paidGateEnabled: Boolean(r.isTrueLyriaAudio),
            estimatedCostUsd: r.isMockTest ? 0 : 0.1,
            actualCostUsd: 0,
            retriesAttempted: 0,
            statusMessageAr: explanationText,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
          setLivePhase(phaseStatus);
        } else {
          setLatestResult(null);
          setLatestJob(null);
          setLivePhase(null);
        }
      } catch {
        // non-blocking
      }

      setSideTab('spec');
      setMobileStep(restoredHasPreviews ? 'preview' : restoredSpec.approvedLyrics.trim() ? 'spec' : 'idea');
      showNotice('success', `تم فتح العمل المحفوظ «${req.title}».`);
    },
    [user, userPreferences, showNotice]
  );

  const handleDeleteRequest = useCallback(
    async (requestId: string) => {
      try {
        await deleteMusicRequestRecord(requestId);
        setSavedRequests((prev) => prev.filter((r) => r.requestId !== requestId));
        if (activeRequestId === requestId) {
          setActiveRequestId(null);
          setRequestSavedInDb(false);
          setPromptVersions([]);
          setPreviews([]);
          setActivePreviewId(null);
        }
        showNotice('success', 'تم حذف الطلب من مكتبتك.');
      } catch {
        showNotice('error', 'تعذر حذف الطلب.');
      }
    },
    [activeRequestId, showNotice]
  );

  const handleStartNewWork = useCallback(() => {
    setActiveRequestId(null);
    setRequestSavedInDb(false);
    setSpec(
      createDefaultClientSpec(userPreferences?.defaultDialect, userPreferences?.excludedInstruments)
    );
    setCurrentStage('work_type');
    setProgressPercent(0);
    setReadyForReview(false);
    setComposedPrompt(null);
    setLatestJob(null);
    setLatestResult(null);
    setPreviews([]);
    setActivePreviewId(null);
    setPendingRevisionPlan(null);
    setLivePhase(null);
    setLastRevisionNoticeAr(null);
    setPromptVersions([]);
    setInstrumentalReference(null);
    setSelectedTemplateId(null);
    setTemplatesCollapsed(false);
    setMessages([createWelcomeMessage(userPreferences)]);
    setSideTab('spec');
    setMobileStep('idea');
    setNotice(null);
  }, [userPreferences]);

  const activeStageIndex = Math.max(
    0,
    ORDERED_STAGES.indexOf(
      currentStage === 'extra_details'
        ? 'arrangement'
        : currentStage === 'generating' || currentStage === 'completed'
        ? 'review'
        : currentStage
    )
  );

  const canProceedToSpec = Boolean(spec.workType || spec.approvedLyrics.trim().length > 0);

  return (
    <div dir="rtl" className="w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
      {/* Compact Top Studio Header */}
      <div className="rounded-2xl border border-[#1E2230] bg-[#0E1119] px-4 sm:px-5 py-3.5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#D4A853]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Google Lyria 4</span>
            </span>
            <span className="text-[#353B4E]" aria-hidden="true">·</span>
            <span className="text-[#A9A295]">
              <strong className="text-[#F5F2EB]">{STAGE_LABELS_AR[currentStage]}</strong>
            </span>
            <span className="text-[#353B4E]" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#D4A853]">
              {progressPercent}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-base sm:text-xl font-extrabold text-[#F5F2EB] truncate">
              استوديو المنتج الموسيقي الذكي
            </h1>
            <button
              type="button"
              onClick={handleStartNewWork}
              className="lg:hidden min-h-[40px] px-3 py-1.5 rounded-xl border border-[#2A3040] bg-[#141824] hover:border-[#D4A853]/70 text-xs font-bold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4A853]" />
              <span>جديد</span>
            </button>
          </div>
          {/* Clean 7-segment progress track */}
          <div className="flex items-center gap-1.5 max-w-md pt-0.5" aria-label="تقدم مراحل الإنتاج">
            {ORDERED_STAGES.map((st, idx) => (
              <div
                key={st}
                title={STAGE_LABELS_AR[st]}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  idx <= activeStageIndex ? 'bg-[#D4A853]' : 'bg-[#212636]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Desktop-only Right Mode Switcher + New Work CTA */}
        <div className="hidden lg:flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl border border-[#242938] bg-[#0B0D14] p-1">
            <button
              type="button"
              onClick={() => setSideTab('spec')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                sideTab === 'spec'
                  ? 'bg-[#D4A853] text-[#0B0C10]'
                  : 'text-[#A9A295] hover:text-[#F5F2EB]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>ملخص العمل والمعاينة</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSideTab('library');
                if (user) refreshLibrary();
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                sideTab === 'library'
                  ? 'bg-[#D4A853] text-[#0B0C10]'
                  : 'text-[#A9A295] hover:text-[#F5F2EB]'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>مكتبة أعمالي ({savedRequests.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleStartNewWork}
            className="px-3.5 py-2 rounded-xl border border-[#2A3040] bg-[#141824] hover:border-[#D4A853]/70 text-xs font-bold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#D4A853]" />
            <span>عمل جديد</span>
          </button>
        </div>
      </div>

      {/* Unified SHEELATI AI MUSIC ENGINE Selector (Google Lyria 4 vs ACE-Step 1.5 — Independent Engines) */}
      <div
        aria-label="اختيار محرك التوليد الموسيقي"
        className="rounded-2xl border border-[#1E2230] bg-[#0D1018] p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      >
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-[#F5F2EB]">اختيار محرك التوليد الغنائي والموسيقي</p>
          <p className="text-[11px] text-[#8E93A3]">
            كل محرك مستقل في إعداده وحالة اتصاله ولا يحدث أي تبديل تلقائي عند الفشل.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedEngine('google_lyria_4')}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-bold text-start transition-colors cursor-pointer ${
              selectedEngine === 'google_lyria_4'
                ? 'border-[#D4A853] bg-[#1B170E] text-[#F5DFAA]'
                : 'border-[#222736] bg-[#0B0D14] text-[#A9A295] hover:text-[#F5F2EB]'
            }`}
          >
            <span className="block">Google Lyria 4</span>
            <span className="block text-[10px] font-normal opacity-80">المحرك الحالي</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedEngine('ace_step_1_5');
              refreshAceStepHealth(true);
            }}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-bold text-start transition-colors cursor-pointer ${
              selectedEngine === 'ace_step_1_5'
                ? 'border-[#D4A853] bg-[#1B170E] text-[#F5DFAA]'
                : 'border-[#222736] bg-[#0B0D14] text-[#A9A295] hover:text-[#F5F2EB]'
            }`}
          >
            <span className="block">ACE-Step 1.5</span>
            <span className="block text-[10px] font-normal opacity-80">
              {aceStepHealth?.connected ? 'متصل · غناء عربي حقيقي' : 'محرك مستقل · غير متصل'}
            </span>
          </button>
        </div>
      </div>

      {selectedEngine === 'ace_step_1_5' ? (
        <AceStepStudioPanel
          isSignedIn={Boolean(user)}
          userUid={user?.uid}
          initialTitle={spec.title}
          initialLyrics={spec.approvedLyrics || spec.rawLyrics}
          initialDialect={spec.dialect}
          initialBpm={spec.bpmTarget}
          musicRequestId={activeRequestId}
          health={aceStepHealth}
          onRefreshHealth={() => refreshAceStepHealth(true)}
          onRequireSignIn={() => navigate('/auth')}
          onNotify={showNotice}
        />
      ) : (
      <>
      {/* Focused 4-Step Mobile & Tablet Navigator (Hidden on Desktop xl:) */}
      <nav
        aria-label="خطوات الإنتاج على الجوال"
        className="xl:hidden rounded-2xl border border-[#1E2230] bg-[#0C0F17] p-1.5 grid grid-cols-4 gap-1"
      >
        {([
          { id: 'idea' as MobileStudioStep, label: '١. الفكرة', Icon: MessageSquare },
          { id: 'spec' as MobileStudioStep, label: '٢. المواصفات', Icon: SlidersHorizontal },
          {
            id: 'preview' as MobileStudioStep,
            label: previews.length > 0 ? `٣. المعاينة (${previews.length})` : '٣. المعاينة',
            Icon: Headphones,
          },
          { id: 'library' as MobileStudioStep, label: '٤. مكتبتي', Icon: FolderOpen },
        ]).map(({ id, label, Icon }) => {
          const active = mobileStep === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMobileStep(id);
                if (id === 'library' && user) refreshLibrary();
              }}
              className={`min-h-[48px] px-1.5 py-2 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#D4A853] text-[#0B0C10]'
                  : 'text-[#A9A295] hover:text-[#F5F2EB] hover:bg-[#141824]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Inline Feedback Notice */}
      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
            notice.kind === 'error'
              ? 'border-red-500/40 bg-red-950/30 text-red-200'
              : 'border-emerald-500/35 bg-emerald-950/25 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.kind === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer shrink-0 min-h-[36px] px-1"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* MOBILE / TABLET FOCUSED STEP-BY-STEP WORKSPACE (< xl) */}
      <div className="xl:hidden space-y-4">
        {mobileStep === 'idea' && (
          <div className="space-y-4">
            <OccasionTemplatesStrip
              selectedTemplateId={selectedTemplateId}
              collapsed={templatesCollapsed}
              disabled={busy || isGenerating}
              onToggleCollapse={() => setTemplatesCollapsed((v) => !v)}
              onApplyTemplate={handleApplyOccasionTemplate}
            />

            <ProducerChatPanel
              messages={messages}
              currentStage={currentStage}
              spec={spec}
              busy={busy || isGenerating}
              onSendMessage={handleSendMessage}
              onUploadLyricsFile={handleUploadLyricsFile}
              onComposeAiLyrics={handleComposeAiLyrics}
              onEnhanceLyrics={handleEnhanceLyrics}
              onApproveLyrics={handleApproveLyrics}
            />

            {/* Clear Mobile Next-Step Footer Action */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setMobileStep('spec')}
                className={`w-full min-h-[48px] px-4 py-3 rounded-xl font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  readyForReview
                    ? 'bg-gradient-to-r from-[#E2B45A] to-[#D4973E] text-[#0B0C10] shadow-lg shadow-[#D4A853]/15'
                    : canProceedToSpec
                    ? 'border border-[#D4A853]/60 bg-[#1A160E] text-[#F5DFAA]'
                    : 'border border-[#242938] bg-[#121622] text-[#C8C3B8]'
                }`}
              >
                <span>
                  {readyForReview
                    ? 'الخطوة التالية: مراجعة المواصفات والنطق والإنتاج'
                    : 'الانتقال إلى خطوة المواصفات والنطق'}
                </span>
                <ArrowLeft className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {mobileStep === 'spec' && (
          <div className="space-y-4">
            <SpecReviewAndResultPanel
              spec={spec}
              catalog={catalog}
              capabilities={capabilities}
              composedPrompt={composedPrompt}
              latestJob={latestJob}
              previews={previews}
              activePreviewId={activePreviewId}
              pendingRevisionPlan={pendingRevisionPlan}
              lastRevisionNoticeAr={lastRevisionNoticeAr}
              livePhaseOverride={livePhase}
              isGenerating={isGenerating}
              elapsedSec={elapsedSec}
              mockTestMode={mockTestMode}
              readyForReview={readyForReview}
              isSignedIn={Boolean(user)}
              busy={busy}
              mobileViewMode="spec_only"
              instrumentalReference={instrumentalReference}
              onSetInstrumentalReference={setInstrumentalReference}
              onToggleMockTestMode={handleToggleMockTestMode}
              onUpdateSpecField={handleUpdateSpecField}
              onApproveAndGenerate={handleApproveAndGenerate}
              onRefreshJobStatus={handleRefreshJobStatus}
              onSelectPreviewSlot={handleSelectPreviewSlot}
              onRatePreview={handleRatePreview}
              onPrepareRevision={handlePrepareRevision}
              onConfirmPreparedRevision={handleConfirmPreparedRevision}
              onCancelPreparedRevision={() => setPendingRevisionPlan(null)}
              onRunLyria4Edit={handleRunLyria4Edit}
              onRequireSignIn={() => navigate('/auth')}
            />

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileStep('idea')}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl border border-[#262C3D] bg-[#121622] text-xs font-bold text-[#E5DFD2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4 text-[#D4A853]" />
                <span>رجوع للفكرة والكلمات</span>
              </button>
              {previews.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMobileStep('preview')}
                  className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl border border-[#D4A853]/55 bg-[#1B170E] text-xs font-bold text-[#F5DFAA] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>عرض المعاينة ({previews.length})</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {mobileStep === 'preview' && (
          <div className="space-y-4">
            <SpecReviewAndResultPanel
              spec={spec}
              catalog={catalog}
              capabilities={capabilities}
              composedPrompt={composedPrompt}
              latestJob={latestJob}
              previews={previews}
              activePreviewId={activePreviewId}
              pendingRevisionPlan={pendingRevisionPlan}
              lastRevisionNoticeAr={lastRevisionNoticeAr}
              livePhaseOverride={livePhase}
              isGenerating={isGenerating}
              elapsedSec={elapsedSec}
              mockTestMode={mockTestMode}
              readyForReview={readyForReview}
              isSignedIn={Boolean(user)}
              busy={busy}
              mobileViewMode="preview_only"
              onJumpToSpecStep={() => setMobileStep('spec')}
              instrumentalReference={instrumentalReference}
              onSetInstrumentalReference={setInstrumentalReference}
              onToggleMockTestMode={handleToggleMockTestMode}
              onUpdateSpecField={handleUpdateSpecField}
              onApproveAndGenerate={handleApproveAndGenerate}
              onRefreshJobStatus={handleRefreshJobStatus}
              onSelectPreviewSlot={handleSelectPreviewSlot}
              onRatePreview={handleRatePreview}
              onPrepareRevision={handlePrepareRevision}
              onConfirmPreparedRevision={handleConfirmPreparedRevision}
              onCancelPreparedRevision={() => setPendingRevisionPlan(null)}
              onRunLyria4Edit={handleRunLyria4Edit}
              onRequireSignIn={() => navigate('/auth')}
            />

            <button
              type="button"
              onClick={() => setMobileStep('spec')}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#262C3D] bg-[#121622] text-xs font-bold text-[#E5DFD2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4 text-[#D4A853]" />
              <span>تعديل المواصفات أو النطق</span>
            </button>
          </div>
        )}

        {mobileStep === 'library' && (
          <MyWorksLibraryPanel
            isSignedIn={Boolean(user)}
            loading={libraryLoading}
            requests={savedRequests}
            activeRequestId={activeRequestId}
            promptVersions={promptVersions}
            userPreferences={userPreferences}
            onSelectRequest={handleSelectRequest}
            onDeleteRequest={handleDeleteRequest}
            onRefresh={refreshLibrary}
            onRequireSignIn={() => navigate('/auth')}
          />
        )}
      </div>

      {/* DESKTOP FULL 12-COLUMN SPLIT RTL WORKSPACE (xl:) */}
      <div className="hidden xl:grid xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-6 space-y-4">
          <OccasionTemplatesStrip
            selectedTemplateId={selectedTemplateId}
            collapsed={templatesCollapsed}
            disabled={busy || isGenerating}
            onToggleCollapse={() => setTemplatesCollapsed((v) => !v)}
            onApplyTemplate={handleApplyOccasionTemplate}
          />

          <ProducerChatPanel
            messages={messages}
            currentStage={currentStage}
            spec={spec}
            busy={busy || isGenerating}
            onSendMessage={handleSendMessage}
            onUploadLyricsFile={handleUploadLyricsFile}
            onComposeAiLyrics={handleComposeAiLyrics}
            onEnhanceLyrics={handleEnhanceLyrics}
            onApproveLyrics={handleApproveLyrics}
          />
        </div>

        <div className="xl:col-span-6">
          {sideTab === 'spec' ? (
            <SpecReviewAndResultPanel
              spec={spec}
              catalog={catalog}
              capabilities={capabilities}
              composedPrompt={composedPrompt}
              latestJob={latestJob}
              previews={previews}
              activePreviewId={activePreviewId}
              pendingRevisionPlan={pendingRevisionPlan}
              lastRevisionNoticeAr={lastRevisionNoticeAr}
              livePhaseOverride={livePhase}
              isGenerating={isGenerating}
              elapsedSec={elapsedSec}
              mockTestMode={mockTestMode}
              readyForReview={readyForReview}
              isSignedIn={Boolean(user)}
              busy={busy}
              mobileViewMode="all"
              instrumentalReference={instrumentalReference}
              onSetInstrumentalReference={setInstrumentalReference}
              onToggleMockTestMode={handleToggleMockTestMode}
              onUpdateSpecField={handleUpdateSpecField}
              onApproveAndGenerate={handleApproveAndGenerate}
              onRefreshJobStatus={handleRefreshJobStatus}
              onSelectPreviewSlot={handleSelectPreviewSlot}
              onRatePreview={handleRatePreview}
              onPrepareRevision={handlePrepareRevision}
              onConfirmPreparedRevision={handleConfirmPreparedRevision}
              onCancelPreparedRevision={() => setPendingRevisionPlan(null)}
              onRunLyria4Edit={handleRunLyria4Edit}
              onRequireSignIn={() => navigate('/auth')}
            />
          ) : (
            <MyWorksLibraryPanel
              isSignedIn={Boolean(user)}
              loading={libraryLoading}
              requests={savedRequests}
              activeRequestId={activeRequestId}
              promptVersions={promptVersions}
              userPreferences={userPreferences}
              onSelectRequest={handleSelectRequest}
              onDeleteRequest={handleDeleteRequest}
              onRefresh={refreshLibrary}
              onRequireSignIn={() => navigate('/auth')}
            />
          )}
        </div>
      </div>
      </>
      )}
    </div>
  );
};
