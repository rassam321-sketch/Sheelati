import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_PRICING_CONFIG,
  DEFAULT_VOICE_PROFILES,
} from '../data/catalog';
import {
  AdminPermissions,
  AdminRecord,
  AudioAsset,
  AudioPreview,
  GenerationJob,
  NotificationItem,
  OrderRecord,
  PaymentRecord,
  PlatformSettings,
  PricingConfig,
  SavedGenerationPreviewRecord,
  SavedGenerationResultRecord,
  SavedLyric,
  SavedMusicRequestRecord,
  SavedPromptVersionRecord,
  ShaylaProject,
  StudioDraft,
  UserMusicPreferenceRecord,
  UserProfile,
  UserRole,
  VideoProject,
  VoiceProfileConfig,
} from '../types/sheelati';

export const MAX_INVITED_ADMINS = 10;

export function emailToAdminDocId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function isValidGmailAddress(email: string): boolean {
  return /^[a-z0-9._%+-]+@gmail\.com$/i.test(email.trim());
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

// Strict payload sanitizers synchronized verbatim with firebase-blueprint.json maxLength limits
function clampStr(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

export async function ensureUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      // Ensure bootstrapped admin email gets super_admin role visibility in UI
      if (params.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && existing.role !== 'super_admin') {
        return { ...existing, role: 'super_admin' };
      }
      return existing;
    }

    const initialRole: UserRole =
      params.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ? 'super_admin' : 'user';
    const profile: UserProfile = {
      uid: params.uid,
      displayName: clampStr(params.displayName || params.email.split('@')[0] || 'مستخدم شيلتي', 120),
      email: clampStr(params.email, 180),
      phone: '',
      dialectPref: 'najdi',
      role: 'user', // Always create with 'user' per zero-trust rule (bootstrapped admin recognized via email + admins collection)
      credits: DEFAULT_PRICING_CONFIG.freeTrialCredits,
      subscriptionTier: 'free_trial',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);

    // Add welcome notification
    const notifId = makeSafeId('notif');
    await setDoc(doc(db, 'notifications', notifId), {
      ownerId: params.uid,
      title: 'مرحباً بك في شيلتي AI',
      body: 'تمت إضافة 3 أرصدة تجريبية مجانية لحسابك لتجربة صناعة شيلتك الأولى.',
      type: 'success',
      read: false,
      createdAt: serverTimestamp(),
    });

    return { ...profile, role: initialRole };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName?: string; phone?: string; dialectPref?: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...(updates.displayName !== undefined ? { displayName: clampStr(updates.displayName, 120) } : {}),
      ...(updates.phone !== undefined ? { phone: clampStr(updates.phone, 32) } : {}),
      ...(updates.dialectPref !== undefined ? { dialectPref: clampStr(updates.dialectPref, 40) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Public / Admin Settings ---

export async function loadPricingConfig(): Promise<PricingConfig> {
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'pricing'));
    if (snap.exists() && snap.data()?.payload) {
      return snap.data().payload as PricingConfig;
    }
    return DEFAULT_PRICING_CONFIG;
  } catch {
    return DEFAULT_PRICING_CONFIG;
  }
}

export async function loadVoiceProfiles(): Promise<VoiceProfileConfig[]> {
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'voices'));
    if (snap.exists() && Array.isArray(snap.data()?.payload?.voices)) {
      return snap.data().payload.voices as VoiceProfileConfig[];
    }
    return DEFAULT_VOICE_PROFILES;
  } catch {
    return DEFAULT_VOICE_PROFILES;
  }
}

export async function loadPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'platform'));
    if (snap.exists() && snap.data()?.payload) {
      return { ...DEFAULT_PLATFORM_SETTINGS, ...(snap.data().payload as PlatformSettings) };
    }
    return DEFAULT_PLATFORM_SETTINGS;
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

export async function saveAdminSetting(
  settingKey: 'pricing' | 'voices' | 'platform' | 'studio_presets',
  payload: Record<string, unknown>,
  updatedBy: string
): Promise<void> {
  const path = `adminSettings/${settingKey}`;
  try {
    await setDoc(doc(db, 'adminSettings', settingKey), {
      settingKey,
      payload,
      updatedBy: clampStr(updatedBy, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Projects, Lyrics, Generation Jobs, Previews ---

export async function createOrUpdateProject(
  project: Omit<ShaylaProject, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<string> {
  const path = `projects/${project.id}`;
  try {
    const sanitized = {
      ownerId: project.ownerId,
      title: clampStr(project.title || 'شيلة بدون عنوان', 160),
      lyrics: clampStr(project.lyrics, 12000),
      tashkeelLyrics: clampStr(project.tashkeelLyrics || '', 15000),
      category: clampStr(project.category, 60),
      regionalStyle: clampStr(project.regionalStyle, 60),
      maqam: clampStr(project.maqam, 40),
      mood: clampStr(project.mood, 40),
      tempo: project.tempo,
      bpm: Math.max(50, Math.min(200, Number(project.bpm) || 100)),
      instruments: (project.instruments || []).slice(0, 12),
      vocalProfileId: clampStr(project.vocalProfileId, 60),
      vocalSettings: project.vocalSettings,
      productionSettings: project.productionSettings,
      lyricsRightsConfirmed: Boolean(project.lyricsRightsConfirmed),
      selectedPreviewId: clampStr(project.selectedPreviewId || '', 128),
      status: project.status,
    };

    if (isNew) {
      await setDoc(doc(db, 'projects', project.id), {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'projects', project.id), {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    }
    return project.id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveGenerationAndPreviews(input: {
  ownerId: string;
  projectId: string;
  jobId: string;
  providerId?: string;
  providerName: string;
  providerMode: 'demo' | 'live';
  engineMode?: 'hybrid_demo' | 'real_ai';
  isTrueSinging?: boolean;
  selectedVoiceId?: string;
  estimatedCostUsd?: number;
  totalDurationMs?: number;
  promptSummary: string;
  previews: Array<Omit<AudioPreview, 'id' | 'ownerId' | 'projectId' | 'jobId' | 'createdAt'>>;
}): Promise<AudioPreview[]> {
  try {
    const batch = writeBatch(db);
    const jobRef = doc(db, 'generationJobs', input.jobId);
    const previewStatuses: Record<'A' | 'B' | 'C', string> = { A: 'ready', B: 'ready', C: 'ready' };
    for (const p of input.previews) {
      previewStatuses[p.variant] = p.status || 'ready';
    }

    batch.set(jobRef, {
      ownerId: input.ownerId,
      projectId: input.projectId,
      providerId: clampStr(input.providerId || 'sheelati_hybrid_vocal_dsp', 80),
      providerName: clampStr(input.providerName, 120),
      providerMode: input.providerMode,
      engineMode: input.engineMode || (input.providerMode === 'live' ? 'real_ai' : 'hybrid_demo'),
      isTrueSinging: Boolean(input.isTrueSinging),
      selectedVoiceId: clampStr(input.selectedVoiceId || 'male_deep_powerful', 80),
      status: input.previews.every((p) => (p.status || 'ready') === 'ready') ? 'completed' : 'partial_failed',
      previewStatuses,
      estimatedCostUsd: Math.max(0, Number(input.estimatedCostUsd) || 0),
      totalDurationMs: Math.max(0, Number(input.totalDurationMs) || 0),
      promptSummary: clampStr(input.promptSummary, 2000),
      errorMessage: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const savedPreviews: AudioPreview[] = [];
    for (const p of input.previews) {
      const previewId = makeSafeId(`prev_${p.variant.toLowerCase()}`);
      const previewRef = doc(db, 'previews', previewId);
      const docPayload = {
        ownerId: input.ownerId,
        projectId: input.projectId,
        jobId: input.jobId,
        variant: p.variant,
        labelAr: clampStr(p.labelAr, 160),
        labelEn: clampStr(p.labelEn || '', 160),
        styleDescriptionAr: clampStr(p.styleDescriptionAr || '', 600),
        styleDescriptionEn: clampStr(p.styleDescriptionEn || '', 600),
        durationSec: Math.max(1, Number(p.durationSec) || 18),
        waveform: (p.waveform && p.waveform.length > 0 ? p.waveform : [0.3, 0.5, 0.4]).slice(0, 80),
        audioSeed: clampStr(p.audioSeed || `${input.projectId}_${p.variant}`, 160),
        maqam: clampStr(p.maqam || 'bayati', 40),
        bpm: Math.max(50, Math.min(200, Number(p.bpm) || 100)),
        regionalStyle: clampStr(p.regionalStyle || 'najdi', 60),
        providerMode: p.providerMode,
        isSelected: false,
        createdAt: serverTimestamp(),
      };
      batch.set(previewRef, docPayload);

      // Phase 2 normalized preview tracking record
      batch.set(doc(db, 'generationPreviews', previewId), {
        ownerId: input.ownerId,
        projectId: input.projectId,
        jobId: input.jobId,
        variant: p.variant,
        providerId: clampStr(p.providerId || input.providerId || 'sheelati_hybrid_vocal_dsp', 80),
        engineMode: p.engineMode || (p.providerMode === 'live' ? 'real_ai' : 'hybrid_demo'),
        isTrueSinging: Boolean(p.isTrueSinging),
        assetId: clampStr(p.assetId || '', 128),
        mimeType: p.engineMode === 'real_ai' ? 'audio/mpeg' : 'audio/wav',
        durationSec: Math.max(0, Number(p.durationSec) || 18),
        estimatedCostUsd: Math.max(0, Number(p.estimatedCostUsd) || 0),
        status: p.status || 'ready',
        isSelected: false,
        createdAt: serverTimestamp(),
      });

      savedPreviews.push({
        ...docPayload,
        id: previewId,
        previewUrl: p.previewUrl,
        expiresAt: p.expiresAt,
        providerId: p.providerId,
        engineMode: p.engineMode,
        isTrueSinging: p.isTrueSinging,
        status: p.status || 'ready',
        errorMessage: p.errorMessage,
        assetId: p.assetId,
        estimatedCostUsd: p.estimatedCostUsd,
        vocalId: p.vocalId,
        vocalProfileId: p.vocalProfileId,
        hasArtistVocal: p.hasArtistVocal,
      });
    }

    await batch.commit();
    return savedPreviews;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'generationJobs+previews');
  }
}

export async function saveLyricsProjectRecord(input: {
  ownerId: string;
  projectId?: string;
  title: string;
  originalLyrics: string;
  suggestedTashkeelLyrics?: string;
  useApprovedTashkeel: boolean;
  detectedDialectAr?: string;
  estimatedMeterAr?: string;
  rhymePatternAr?: string;
  sectionCount?: number;
  ambiguityCount?: number;
}): Promise<string> {
  const id = makeSafeId('lyrp');
  try {
    await setDoc(doc(db, 'lyricsProjects', id), {
      ownerId: input.ownerId,
      projectId: clampStr(input.projectId || '', 128),
      title: clampStr(input.title || 'قصيدة شيلة', 160),
      originalLyrics: clampStr(input.originalLyrics, 12000),
      suggestedTashkeelLyrics: clampStr(input.suggestedTashkeelLyrics || '', 15000),
      useApprovedTashkeel: Boolean(input.useApprovedTashkeel),
      detectedDialectAr: clampStr(input.detectedDialectAr || '', 120),
      estimatedMeterAr: clampStr(input.estimatedMeterAr || '', 160),
      rhymePatternAr: clampStr(input.rhymePatternAr || '', 160),
      sectionCount: Math.max(0, Math.min(100, Number(input.sectionCount) || 0)),
      ambiguityCount: Math.max(0, Math.min(100, Number(input.ambiguityCount) || 0)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lyricsProjects/${id}`);
  }
}

export async function saveGenerationSettingsRecord(input: {
  activeProviderId: string;
  maxDurationSec: number;
  maxSimultaneousJobs: number;
  dailyUserQuota: number;
  maxRetriesPerPreview: number;
  audioRetentionHours: number;
  updatedBy: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'generationSettings', 'default'), {
      settingId: 'default',
      activeProviderId: clampStr(input.activeProviderId, 80),
      maxDurationSec: Math.max(15, Math.min(180, Number(input.maxDurationSec) || 36)),
      maxSimultaneousJobs: Math.max(1, Math.min(20, Number(input.maxSimultaneousJobs) || 4)),
      dailyUserQuota: Math.max(1, Math.min(200, Number(input.dailyUserQuota) || 15)),
      maxRetriesPerPreview: Math.max(0, Math.min(3, Number(input.maxRetriesPerPreview) || 1)),
      audioRetentionHours: Math.max(1, Math.min(720, Number(input.audioRetentionHours) || 48)),
      updatedBy: clampStr(input.updatedBy, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'generationSettings/default');
  }
}

export async function selectProjectPreview(
  projectId: string,
  previewId: string,
  allPreviewIds: string[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'projects', projectId), {
      selectedPreviewId: previewId,
      updatedAt: serverTimestamp(),
    });
    for (const pid of allPreviewIds) {
      batch.update(doc(db, 'previews', pid), {
        isSelected: pid === previewId,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function saveLyricToLibrary(
  lyric: Omit<SavedLyric, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeSafeId('lyr');
  const path = `lyrics/${id}`;
  try {
    await setDoc(doc(db, 'lyrics', id), {
      ownerId: lyric.ownerId,
      projectId: clampStr(lyric.projectId || '', 128),
      title: clampStr(lyric.title || 'قصيدة محفوظة', 160),
      content: clampStr(lyric.content, 12000),
      tashkeelContent: clampStr(lyric.tashkeelContent || '', 15000),
      category: clampStr(lyric.category || 'general', 60),
      wordCount: Number(lyric.wordCount) || 0,
      charCount: Number(lyric.charCount) || 0,
      meterNotes: clampStr(lyric.meterNotes || '', 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createOrderAndPayment(input: {
  order: Omit<OrderRecord, 'createdAt' | 'updatedAt'>;
  payment: Omit<PaymentRecord, 'createdAt' | 'updatedAt'>;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', input.order.id), {
      ownerId: input.order.ownerId,
      projectId: input.order.projectId,
      previewId: input.order.previewId,
      previewVariant: input.order.previewVariant,
      shaylaTitle: clampStr(input.order.shaylaTitle, 160),
      packageId: clampStr(input.order.packageId, 60),
      packageName: clampStr(input.order.packageName, 140),
      subtotalSar: Number(input.order.subtotalSar),
      vatRate: Number(input.order.vatRate),
      vatAmountSar: Number(input.order.vatAmountSar),
      discountSar: Number(input.order.discountSar),
      totalSar: Number(input.order.totalSar),
      currency: 'SAR',
      promoCode: clampStr(input.order.promoCode || '', 40),
      status: input.order.status,
      paymentMode: input.order.paymentMode,
      gateway: clampStr(input.order.gateway, 40),
      transactionId: clampStr(input.order.transactionId, 120),
      invoiceNumber: clampStr(input.order.invoiceNumber, 60),
      audioMeta: input.order.audioMeta || {},
      shareToken: clampStr(input.order.shareToken || makeSafeId('shr'), 80),
      downloadCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'payments', input.payment.id), {
      ownerId: input.payment.ownerId,
      orderId: input.payment.orderId,
      sessionId: clampStr(input.payment.sessionId, 128),
      gateway: clampStr(input.payment.gateway, 40),
      mode: input.payment.mode,
      transactionId: clampStr(input.payment.transactionId, 120),
      amountSar: Number(input.payment.amountSar),
      currency: 'SAR',
      status: input.payment.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${input.order.id}`);
  }
}

export async function syncOrderPaymentStatus(input: {
  orderId: string;
  paymentId: string;
  projectId: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', input.orderId), {
      status: input.status,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'payments', input.paymentId), {
      status: input.status,
      updatedAt: serverTimestamp(),
    });
    if (input.status === 'paid') {
      batch.update(doc(db, 'projects', input.projectId), {
        status: 'purchased',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${input.orderId}`);
  }
}

export async function recordAudioDownload(asset: Omit<AudioAsset, 'id' | 'createdAt'>): Promise<void> {
  const id = makeSafeId('asset');
  try {
    await setDoc(doc(db, 'audioAssets', id), {
      ...asset,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audioAssets/${id}`);
  }
}

export async function saveVideoDraft(
  draft: Omit<VideoProject, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeSafeId('vid');
  try {
    await setDoc(doc(db, 'videoProjects', id), {
      ownerId: draft.ownerId,
      projectId: clampStr(draft.projectId || '', 128),
      title: clampStr(draft.title || 'مسودة فيديو شيلة', 160),
      aspectRatio: draft.aspectRatio,
      templateId: clampStr(draft.templateId, 60),
      captionText: clampStr(draft.captionText || '', 300),
      imageCount: Math.max(0, Math.min(50, Number(draft.imageCount) || 0)),
      status: 'draft_coming_soon',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `videoProjects/${id}`);
  }
}

// --- User Scoped Read Queries (Bounded + Auth-Gated) ---

export async function fetchUserProjects(uid: string): Promise<ShaylaProject[]> {
  try {
    const q = query(
      collection(db, 'projects'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShaylaProject, 'id'>) }));
  } catch (error) {
    // Fallback without orderBy if composite index is still building
    try {
      const q2 = query(collection(db, 'projects'), where('ownerId', '==', uid), limit(50));
      const snap = await getDocs(q2);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShaylaProject, 'id'>) }));
    } catch (e2) {
      handleFirestoreError(e2, OperationType.LIST, 'projects');
    }
  }
}

export async function fetchProjectPreviews(uid: string, projectId: string): Promise<AudioPreview[]> {
  try {
    const q = query(
      collection(db, 'previews'),
      where('ownerId', '==', uid),
      where('projectId', '==', projectId),
      limit(12)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AudioPreview, 'id'>) }))
      .sort((a, b) => a.variant.localeCompare(b.variant));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'previews');
  }
}

export async function fetchUserOrders(uid: string): Promise<OrderRecord[]> {
  try {
    const q = query(collection(db, 'orders'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function fetchOrderById(orderId: string): Promise<OrderRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'orders', orderId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<OrderRecord, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `orders/${orderId}`);
  }
}

export async function fetchUserLyrics(uid: string): Promise<SavedLyric[]> {
  try {
    const q = query(collection(db, 'lyrics'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedLyric, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lyrics');
  }
}

export async function fetchUserVideoDrafts(uid: string): Promise<VideoProject[]> {
  try {
    const q = query(collection(db, 'videoProjects'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoProject, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'videoProjects');
  }
}

export async function fetchUserNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const q = query(collection(db, 'notifications'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

// --- Admin Queries & Gmail Admin Roster Management (Max 10 Admins) ---

export async function fetchAdminRecordByEmail(email: string): Promise<AdminRecord | null> {
  if (!email) return null;
  const id = emailToAdminDocId(email);
  try {
    const snap = await getDoc(doc(db, 'admins', id));
    if (!snap.exists()) return null;
    return snap.data() as AdminRecord;
  } catch {
    return null;
  }
}

export async function fetchAdminsList(): Promise<AdminRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(20)));
    return snap.docs
      .map((d) => d.data() as AdminRecord)
      .sort((a, b) => (a.slotNumber || 0) - (b.slotNumber || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function addInvitedAdmin(input: {
  email: string;
  displayName: string;
  role: 'admin' | 'support' | 'finance';
  permissions: AdminPermissions;
  addedByEmail: string;
  addedByUid: string;
}): Promise<AdminRecord> {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!isValidGmailAddress(normalizedEmail)) {
    throw new Error('يجب إدخال بريد Gmail صالح ينتهي بـ @gmail.com');
  }
  if (normalizedEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('هذا البريد هو بريد مدير الموقع الرئيسي (Super Admin) بالفعل.');
  }

  const currentAdmins = await fetchAdminsList();
  if (currentAdmins.length >= MAX_INVITED_ADMINS) {
    throw new Error(`تم الوصول للحد الأقصى المسموح به (${MAX_INVITED_ADMINS} مدراء إضافيين).`);
  }

  const docId = emailToAdminDocId(normalizedEmail);
  if (currentAdmins.some((a) => a.id === docId || a.email.toLowerCase() === normalizedEmail)) {
    throw new Error('هذا البريد مضاف بالفعل في قائمة المدراء.');
  }

  const usedSlots = new Set(currentAdmins.map((a) => a.slotNumber));
  let slotNumber = 1;
  while (usedSlots.has(slotNumber) && slotNumber <= MAX_INVITED_ADMINS) {
    slotNumber += 1;
  }
  if (slotNumber > MAX_INVITED_ADMINS) {
    throw new Error(`لا توجد مقاعد إدارية شاغرة من أصل ${MAX_INVITED_ADMINS}.`);
  }

  const newRecord: AdminRecord = {
    id: docId,
    email: normalizedEmail,
    displayName: clampStr(input.displayName || normalizedEmail.split('@')[0], 120),
    role: input.role,
    permissions: input.permissions,
    active: true,
    slotNumber,
    addedBy: clampStr(input.addedByEmail, 180),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins', docId), {
      ...newRecord,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nextIds = [...currentAdmins.map((a) => a.id), docId].slice(0, MAX_INVITED_ADMINS);
    batch.set(doc(db, 'adminSettings', 'admin_roster'), {
      settingKey: 'admin_roster',
      payload: { adminIds: nextIds },
      updatedBy: clampStr(input.addedByUid, 128),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return newRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${docId}`);
  }
}

export async function updateInvitedAdmin(
  adminId: string,
  updates: {
    displayName?: string;
    role?: 'admin' | 'support' | 'finance';
    permissions?: AdminPermissions;
    active?: boolean;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'admins', adminId), {
      ...(updates.displayName !== undefined ? { displayName: clampStr(updates.displayName, 120) } : {}),
      ...(updates.role !== undefined ? { role: updates.role } : {}),
      ...(updates.permissions !== undefined ? { permissions: updates.permissions } : {}),
      ...(updates.active !== undefined ? { active: Boolean(updates.active) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admins/${adminId}`);
  }
}

export async function removeInvitedAdmin(adminId: string, updatedByUid: string): Promise<void> {
  const currentAdmins = await fetchAdminsList();
  const nextIds = currentAdmins.filter((a) => a.id !== adminId).map((a) => a.id);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'admins', adminId));
    batch.set(doc(db, 'adminSettings', 'admin_roster'), {
      settingKey: 'admin_roster',
      payload: { adminIds: nextIds },
      updatedBy: clampStr(updatedByUid, 128),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${adminId}`);
  }
}

export async function fetchAdminAnalyticsData() {
  try {
    const [usersSnap, projectsSnap, jobsSnap, ordersSnap, paymentsSnap, assetsSnap, adminsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'users'), limit(150))),
        getDocs(query(collection(db, 'projects'), limit(150))),
        getDocs(query(collection(db, 'generationJobs'), limit(150))),
        getDocs(query(collection(db, 'orders'), limit(150))),
        getDocs(query(collection(db, 'payments'), limit(150))),
        getDocs(query(collection(db, 'audioAssets'), limit(100))),
        getDocs(query(collection(db, 'admins'), limit(20))),
      ]);

    return {
      users: usersSnap.docs.map((d) => d.data() as UserProfile),
      projects: projectsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShaylaProject, 'id'>) })),
      jobs: jobsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GenerationJob, 'id'>) })),
      orders: ordersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) })),
      payments: paymentsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) })),
      audioAssets: assetsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AudioAsset, 'id'>) })),
      admins: adminsSnap.docs
        .map((d) => d.data() as AdminRecord)
        .sort((a, b) => (a.slotNumber || 0) - (b.slotNumber || 0)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_analytics');
  }
}

export async function adminUpdateUser(
  targetUid: string,
  updates: { credits?: number; role?: UserRole }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      ...(updates.credits !== undefined ? { credits: Math.max(0, Number(updates.credits)) } : {}),
      ...(updates.role !== undefined ? { role: updates.role } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminUpdateOrderStatus(
  orderId: string,
  status: 'pending' | 'paid' | 'failed' | 'refunded'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function saveProjectArrangement(
  projectId: string,
  updates: {
    title: string;
    lyrics: string;
    maqam: string;
    regionalStyle: string;
    bpm: number;
    reverb: number;
    echo: number;
    stereoWidth: number;
    durationSec: number;
    existingProduction: ShaylaProject['productionSettings'];
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      title: clampStr(updates.title || 'شيلة معدلة', 160),
      lyrics: clampStr(updates.lyrics, 12000),
      maqam: clampStr(updates.maqam, 40),
      regionalStyle: clampStr(updates.regionalStyle, 60),
      bpm: Math.max(50, Math.min(200, Number(updates.bpm) || 100)),
      productionSettings: {
        ...updates.existingProduction,
        reverb: Math.max(0, Math.min(100, Number(updates.reverb) || 35)),
        echo: Math.max(0, Math.min(100, Number(updates.echo) || 20)),
        stereoWidth: Math.max(0, Math.min(100, Number(updates.stereoWidth) || 75)),
        durationSec: Math.max(10, Math.min(300, Number(updates.durationSec) || 24)),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export function studioDraftDocId(uid: string, studioType: 'shayla' | 'song' | 'zaffa'): string {
  return `draft_${uid}_${studioType}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function loadStudioDraft(
  uid: string,
  studioType: 'shayla' | 'song' | 'zaffa'
): Promise<StudioDraft | null> {
  const id = studioDraftDocId(uid, studioType);
  const path = `studioDrafts/${id}`;
  try {
    const snap = await getDoc(doc(db, 'studioDrafts', id));
    if (!snap.exists()) return null;
    return snap.data() as StudioDraft;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStudioDraft(
  draft: Omit<StudioDraft, 'draftId' | 'createdAt' | 'updatedAt'>,
  hasExistingDraft: boolean
): Promise<StudioDraft> {
  const id = studioDraftDocId(draft.ownerId, draft.studioType);
  const path = `studioDrafts/${id}`;
  const clampedStep = Math.max(1, Math.min(12, Math.round(Number(draft.step) || 1)));
  const clampedBpm = Math.max(68, Math.min(148, Math.round(Number(draft.bpm) || 100)));
  const clampedDuration = Math.max(30, Math.min(300, Math.round(Number(draft.durationSec) || 120)));
  const clampedVocalBal = Math.max(0, Math.min(100, Math.round(Number(draft.vocalBalance) || 82)));
  const clampedWarmth = Math.max(0, Math.min(100, Math.round(Number(draft.masteringWarmth) || 65)));

  const mutableFields = {
    step: clampedStep,
    subGenre: clampStr(draft.subGenre, 60),
    title: clampStr(draft.title, 160),
    lyrics: (draft.lyrics || '').slice(0, 12000),
    zaffaGroomName: clampStr(draft.zaffaGroomName, 80),
    zaffaBrideName: clampStr(draft.zaffaBrideName, 80),
    zaffaFamilyName: clampStr(draft.zaffaFamilyName, 80),
    dialect: clampStr(draft.dialect || 'najdi', 40),
    voiceProfileId: clampStr(draft.voiceProfileId || 'male_deep_powerful', 80),
    regionalStyle: clampStr(draft.regionalStyle || 'najdi', 60),
    maqam: clampStr(draft.maqam || 'bayati', 40),
    mood: clampStr(draft.mood || 'luxurious', 40),
    bpm: clampedBpm,
    durationSec: clampedDuration,
    preferredFormat: (draft.preferredFormat === 'mp3' ? 'mp3' : 'wav') as 'wav' | 'mp3',
    instrumentalOnly: Boolean(draft.instrumentalOnly),
    preferredProviderId: clampStr(draft.preferredProviderId || 'google_lyria_4', 80),
    useApprovedTashkeel: Boolean(draft.useApprovedTashkeel),
    selectedVariant: (['A', 'B', 'C'].includes(draft.selectedVariant)
      ? draft.selectedVariant
      : 'A') as 'A' | 'B' | 'C',
    vocalBalance: clampedVocalBal,
    masteringWarmth: clampedWarmth,
  };

  try {
    const ref = doc(db, 'studioDrafts', id);
    if (hasExistingDraft) {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        draftId: id,
        ownerId: draft.ownerId,
        studioType: draft.studioType,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      draftId: id,
      ownerId: draft.ownerId,
      studioType: draft.studioType,
      ...mutableFields,
    };
  } catch (error) {
    handleFirestoreError(error, hasExistingDraft ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteStudioDraft(
  uid: string,
  studioType: 'shayla' | 'song' | 'zaffa'
): Promise<void> {
  const id = studioDraftDocId(uid, studioType);
  const path = `studioDrafts/${id}`;
  try {
    await deleteDoc(doc(db, 'studioDrafts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Intelligent Music Producer Studio (Google Lyria Methodology) ---

export async function loadUserMusicPreferences(
  uid: string
): Promise<UserMusicPreferenceRecord | null> {
  const path = `userPreferences/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userPreferences', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserMusicPreferenceRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserMusicPreferences(
  uid: string,
  updates: Omit<UserMusicPreferenceRecord, 'uid' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `userPreferences/${uid}`;
  try {
    const ref = doc(db, 'userPreferences', uid);
    const snap = await getDoc(ref);
    const sanitized = {
      ...(updates.defaultDialect !== undefined ? { defaultDialect: clampStr(updates.defaultDialect, 80) } : {}),
      ...(updates.preferredWorkTypes !== undefined
        ? { preferredWorkTypes: updates.preferredWorkTypes.slice(0, 12).map((s) => clampStr(s, 60)) }
        : {}),
      ...(updates.preferredStyles !== undefined
        ? { preferredStyles: updates.preferredStyles.slice(0, 12).map((s) => clampStr(s, 60)) }
        : {}),
      ...(updates.preferredVocalCharacter !== undefined
        ? { preferredVocalCharacter: clampStr(updates.preferredVocalCharacter, 60) }
        : {}),
      ...(updates.excludedInstruments !== undefined
        ? { excludedInstruments: updates.excludedInstruments.slice(0, 12).map((s) => clampStr(s, 60)) }
        : {}),
      ...(updates.preferredFormat !== undefined
        ? { preferredFormat: (updates.preferredFormat === 'wav' ? 'wav' : 'mp3') as 'mp3' | 'wav' }
        : {}),
    };

    if (snap.exists()) {
      await updateDoc(ref, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMusicRequestRecord(
  req: Omit<SavedMusicRequestRecord, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<string> {
  const id = req.requestId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `musicRequests/${id}`;
  const mutable = {
    title: clampStr(req.title || 'عمل موسيقي جديد', 160),
    ...(req.workType ? { workType: clampStr(req.workType, 60) } : {}),
    ...(req.musicalStyle ? { musicalStyle: clampStr(req.musicalStyle, 60) } : {}),
    ...(req.dialect ? { dialect: clampStr(req.dialect, 80) } : {}),
    ...(req.rhythmEnergy ? { rhythmEnergy: clampStr(req.rhythmEnergy, 60) } : {}),
    ...(typeof req.bpmTarget === 'number'
      ? { bpmTarget: Math.max(50, Math.min(200, Math.round(req.bpmTarget))) }
      : {}),
    ...(req.vocalCharacter ? { vocalCharacter: clampStr(req.vocalCharacter, 60) } : {}),
    ...(req.vocalDelivery ? { vocalDelivery: clampStr(req.vocalDelivery, 60) } : {}),
    ...(req.arrangement ? { arrangement: clampStr(req.arrangement, 60) } : {}),
    includedInstruments: (req.includedInstruments || []).slice(0, 12).map((s) => clampStr(s, 60)),
    excludedInstruments: (req.excludedInstruments || []).slice(0, 12).map((s) => clampStr(s, 60)),
    approvedLyrics: (req.approvedLyrics || '').slice(0, 12000),
    durationSec: Math.max(30, Math.min(300, Math.round(Number(req.durationSec) || 120))),
    preferredFormat: (req.preferredFormat === 'wav' ? 'wav' : 'mp3') as 'mp3' | 'wav',
    stage: clampStr(req.stage || 'work_type', 40),
    status: req.status,
    ...(req.latestPromptVersionId ? { latestPromptVersionId: clampStr(req.latestPromptVersionId, 128) } : {}),
    ...(req.latestJobId ? { latestJobId: clampStr(req.latestJobId, 128) } : {}),
    ...(req.latestResultId ? { latestResultId: clampStr(req.latestResultId, 128) } : {}),
    ...(req.latestSummaryAr ? { latestSummaryAr: clampStr(req.latestSummaryAr, 1200) } : {}),
    ...(req.specSnapshot ? { specSnapshot: req.specSnapshot } : {}),
    ...(req.messagesSnapshot ? { messagesSnapshot: req.messagesSnapshot.slice(-40) } : {}),
  };

  try {
    const ref = doc(db, 'musicRequests', id);
    if (isNew) {
      await setDoc(ref, {
        requestId: id,
        ownerId: req.ownerId,
        ...mutable,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...mutable,
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function saveProducerProductionBundle(input: {
  ownerId: string;
  musicRequest: Omit<SavedMusicRequestRecord, 'createdAt' | 'updatedAt'>;
  isNewRequest: boolean;
  promptVersion: Omit<SavedPromptVersionRecord, 'createdAt'>;
  job: {
    jobId: string;
    modelId: 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview';
    status: 'awaiting_lyria_activation' | 'pending' | 'queued' | 'processing' | 'completed' | 'failed';
    phaseStatus?: 'ready' | 'sending_request' | 'generating_music' | 'preparing_audio' | 'completed' | 'failed';
    previewSlot?: 1 | 2 | 3;
    previewId?: string;
    isMockTest?: boolean;
    providerFallbackUsed?: boolean;
    userApproved: boolean;
    paidGateEnabled: boolean;
    estimatedCostUsd: number;
    actualCostUsd: number;
    statusMessageAr: string;
    errorMessage?: string;
  };
  result: Omit<SavedGenerationResultRecord, 'createdAt'>;
  preview?: Omit<SavedGenerationPreviewRecord, 'createdAt' | 'updatedAt'>;
}): Promise<void> {
  const reqId = input.musicRequest.requestId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const pvId = input.promptVersion.versionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const jobId = input.job.jobId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const resId = input.result.resultId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const prevId = input.preview?.previewId
    ? input.preview.previewId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
    : undefined;

  // First ensure musicRequest doc exists so relational rules on promptVersions/generationJobs/generationResults/generationPreviews pass
  await saveMusicRequestRecord(
    {
      ...input.musicRequest,
      requestId: reqId,
      latestPromptVersionId: pvId,
      latestJobId: jobId,
      latestResultId: resId,
      latestSummaryAr: input.promptVersion.summaryAr,
    },
    input.isNewRequest
  );

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'promptVersions', pvId), {
      versionId: pvId,
      ownerId: input.ownerId,
      musicRequestId: reqId,
      versionNumber: Math.max(1, Math.min(200, Math.round(input.promptVersion.versionNumber))),
      targetModel: input.promptVersion.targetModel,
      fullPromptEn: (input.promptVersion.fullPromptEn || '').slice(0, 24000),
      summaryAr: clampStr(input.promptVersion.summaryAr, 1200),
      reasonAr: clampStr(input.promptVersion.reasonAr || '', 300),
      composedBy: input.promptVersion.composedBy || 'deterministic_gulf_composer',
      lyricsPreservedVerbatim: Boolean(input.promptVersion.lyricsPreservedVerbatim),
      ...(input.promptVersion.sections ? { sections: input.promptVersion.sections } : {}),
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'generationJobs', jobId), {
      ownerId: input.ownerId,
      musicRequestId: reqId,
      promptVersionId: pvId,
      modelId: input.job.modelId,
      providerId: input.job.isMockTest ? 'mock_lyria_qa_harness' : 'google_lyria',
      providerName: input.job.isMockTest
        ? 'Mock QA Harness ($0 — Test Only)'
        : `Google Lyria (${input.job.modelId})`,
      providerMode: input.job.paidGateEnabled ? 'live' : 'demo',
      engineMode: input.result.isTrueLyriaAudio ? 'real_ai' : 'hybrid_demo',
      isTrueSinging: Boolean(input.result.isTrueLyriaAudio),
      userApproved: Boolean(input.job.userApproved),
      paidGateEnabled: Boolean(input.job.paidGateEnabled),
      status: input.job.status,
      ...(input.job.phaseStatus ? { phaseStatus: input.job.phaseStatus } : {}),
      ...(input.job.previewSlot ? { previewSlot: input.job.previewSlot } : {}),
      ...(prevId ? { previewId: prevId } : {}),
      ...(typeof input.job.isMockTest === 'boolean' ? { isMockTest: input.job.isMockTest } : {}),
      ...(typeof input.job.providerFallbackUsed === 'boolean'
        ? { providerFallbackUsed: input.job.providerFallbackUsed }
        : {}),
      estimatedCostUsd: Math.max(0, Math.min(100, Number(input.job.estimatedCostUsd) || 0)),
      actualCostUsd: Math.max(0, Math.min(100, Number(input.job.actualCostUsd) || 0)),
      promptSummary: clampStr(input.promptVersion.summaryAr, 2000),
      statusMessageAr: clampStr(input.job.statusMessageAr, 1000),
      errorMessage: clampStr(input.job.errorMessage || '', 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'generationResults', resId), {
      resultId: resId,
      ownerId: input.ownerId,
      musicRequestId: reqId,
      jobId,
      promptVersionId: pvId,
      ...(prevId ? { previewId: prevId } : {}),
      ...(input.result.previewSlot ? { previewSlot: input.result.previewSlot } : {}),
      modelId: input.result.modelId,
      status: input.result.status,
      ...(input.result.providerInteractionId
        ? { providerInteractionId: clampStr(input.result.providerInteractionId, 180) }
        : {}),
      ...(input.result.sungLyricsTranscript
        ? { sungLyricsTranscript: input.result.sungLyricsTranscript.slice(0, 12000) }
        : {}),
      ...(input.result.audioAssetId ? { audioAssetId: clampStr(input.result.audioAssetId, 128) } : {}),
      ...(input.result.mimeType ? { mimeType: clampStr(input.result.mimeType, 40) } : {}),
      ...(typeof input.result.durationSec === 'number'
        ? { durationSec: Math.max(0, Math.min(600, input.result.durationSec)) }
        : {}),
      ...(typeof input.result.byteSize === 'number'
        ? { byteSize: Math.max(0, input.result.byteSize) }
        : {}),
      isTrueLyriaAudio: Boolean(input.result.isTrueLyriaAudio),
      ...(typeof input.result.isMockTest === 'boolean' ? { isMockTest: input.result.isMockTest } : {}),
      ...(typeof input.result.providerFallbackUsed === 'boolean'
        ? { providerFallbackUsed: input.result.providerFallbackUsed }
        : {}),
      explanationAr: clampStr(input.result.explanationAr || '', 1000),
      createdAt: serverTimestamp(),
    });

    if (input.preview && prevId) {
      batch.set(doc(db, 'generationPreviews', prevId), {
        previewId: prevId,
        ownerId: input.ownerId,
        musicRequestId: reqId,
        jobId,
        promptVersionId: pvId,
        promptVersionNumber: Math.max(
          1,
          Math.min(200, Math.round(input.preview.promptVersionNumber || input.promptVersion.versionNumber))
        ),
        slotNumber: input.preview.slotNumber,
        variant: input.preview.variant,
        title: clampStr(input.preview.title || input.musicRequest.title, 160),
        ...(input.preview.musicalStyle
          ? { musicalStyle: clampStr(input.preview.musicalStyle, 60) }
          : {}),
        ...(input.preview.dialect ? { dialect: clampStr(input.preview.dialect, 80) } : {}),
        providerId: 'google_lyria',
        providerModel: input.preview.providerModel,
        engineMode: input.preview.isMockTest ? 'hybrid_demo' : 'real_ai',
        isTrueSinging: Boolean(input.preview.isTrueLyriaAudio),
        isTrueLyriaAudio: Boolean(input.preview.isTrueLyriaAudio),
        isMockTest: Boolean(input.preview.isMockTest),
        ...(input.preview.assetId ? { assetId: clampStr(input.preview.assetId, 128) } : {}),
        ...(input.preview.audioUrl ? { audioUrl: clampStr(input.preview.audioUrl, 300) } : {}),
        ...(input.preview.mimeType ? { mimeType: clampStr(input.preview.mimeType, 40) } : {}),
        ...(typeof input.preview.durationSec === 'number'
          ? { durationSec: Math.max(0, Math.min(600, input.preview.durationSec)) }
          : {}),
        ...(typeof input.preview.byteSize === 'number'
          ? { byteSize: Math.max(0, input.preview.byteSize) }
          : {}),
        estimatedCostUsd: Math.max(0, Math.min(100, Number(input.job.actualCostUsd) || 0)),
        status: input.preview.status,
        ...(input.preview.phaseStatus ? { phaseStatus: input.preview.phaseStatus } : {}),
        ...(input.preview.providerInteractionId
          ? { providerInteractionId: clampStr(input.preview.providerInteractionId, 180) }
          : {}),
        ...(input.preview.sungLyricsTranscript
          ? { sungLyricsTranscript: input.preview.sungLyricsTranscript.slice(0, 12000) }
          : {}),
        ...(typeof input.preview.rating === 'number'
          ? { rating: Math.max(1, Math.min(5, Math.round(input.preview.rating))) }
          : {}),
        isSelected: Boolean(input.preview.isSelected),
        explanationAr: clampStr(input.preview.explanationAr || '', 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (input.result.audioAssetId && (input.result.isTrueLyriaAudio || input.result.isMockTest)) {
      const assetDocId = input.result.audioAssetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      batch.set(doc(db, 'audioAssets', assetDocId), {
        ownerId: input.ownerId,
        musicRequestId: reqId,
        jobId,
        assetId: assetDocId,
        providerId: input.result.isMockTest
          ? `mock_qa_${input.result.modelId.replace(/[^a-z0-9]/gi, '_')}`
          : `google_${input.result.modelId.replace(/[^a-z0-9]/gi, '_')}`,
        kind: 'preview',
        mimeType: clampStr(input.result.mimeType || 'audio/mpeg', 40),
        byteSize: Math.max(0, Number(input.result.byteSize) || 0),
        format: input.result.mimeType === 'audio/wav' ? 'wav_16' : 'mp3_320',
        qualityLabel: input.result.isMockTest
          ? `Mock QA Test (${input.result.modelId})`
          : `Google ${input.result.modelId} Preview`,
        durationSec: Math.max(1, Number(input.result.durationSec) || 120),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `producer_bundle/${reqId}`);
  }
}

export async function fetchUserMusicRequests(uid: string): Promise<SavedMusicRequestRecord[]> {
  try {
    const q = query(collection(db, 'musicRequests'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SavedMusicRequestRecord)
      .sort((a, b) => {
        const ta = (a.updatedAt as { seconds?: number } | undefined)?.seconds || 0;
        const tb = (b.updatedAt as { seconds?: number } | undefined)?.seconds || 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'musicRequests');
  }
}

export async function fetchPromptVersionsForRequest(
  uid: string,
  musicRequestId: string
): Promise<SavedPromptVersionRecord[]> {
  try {
    const q = query(
      collection(db, 'promptVersions'),
      where('ownerId', '==', uid),
      where('musicRequestId', '==', musicRequestId),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SavedPromptVersionRecord)
      .sort((a, b) => b.versionNumber - a.versionNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'promptVersions');
  }
}

export async function fetchGenerationResultsForRequest(
  uid: string,
  musicRequestId: string
): Promise<SavedGenerationResultRecord[]> {
  try {
    const q = query(
      collection(db, 'generationResults'),
      where('ownerId', '==', uid),
      where('musicRequestId', '==', musicRequestId),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SavedGenerationResultRecord)
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'generationResults');
  }
}

export async function fetchProducerPreviewsForRequest(
  uid: string,
  musicRequestId: string
): Promise<SavedGenerationPreviewRecord[]> {
  try {
    const q = query(
      collection(db, 'generationPreviews'),
      where('ownerId', '==', uid),
      where('musicRequestId', '==', musicRequestId),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ previewId: d.id, ...(d.data() as Omit<SavedGenerationPreviewRecord, 'previewId'>) }))
      .sort((a, b) => (a.slotNumber || 1) - (b.slotNumber || 1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'generationPreviews');
  }
}

export async function updateProducerPreviewRating(
  previewId: string,
  rating: number
): Promise<void> {
  const path = `generationPreviews/${previewId}`;
  try {
    await updateDoc(doc(db, 'generationPreviews', previewId), {
      rating: Math.max(1, Math.min(5, Math.round(rating))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function selectProducerPreviewRecord(
  previewId: string,
  allPreviewIds: string[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const pid of allPreviewIds) {
      batch.update(doc(db, 'generationPreviews', pid), {
        isSelected: pid === previewId,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `generationPreviews/${previewId}`);
  }
}

export async function deleteMusicRequestRecord(requestId: string): Promise<void> {
  const path = `musicRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'musicRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAceStepJobBundleToFirestore(input: {
  ownerId: string;
  musicRequestId: string;
  jobId: string;
  title: string;
  modelVersion: string;
  lyrics: string;
  style: string;
  productionType: string;
  vocalSettings: Record<string, unknown>;
  musicSettings: Record<string, unknown>;
  jobStatus: 'QUEUED' | 'SUBMITTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  summaryAr: string;
  completedAt?: string;
  audioUrls: string[];
  errorMessage?: string;
  totalDurationMs?: number;
  previews: Array<{
    previewId: string;
    slot: 1 | 2 | 3;
    variant: 'A' | 'B' | 'C';
    status: 'QUEUED' | 'SUBMITTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
    assetId?: string;
    audioUrl?: string;
    mimeType?: string;
    durationSec?: number;
    byteSize?: number;
    sha256?: string;
    isRealAudioVerified: boolean;
    errorMessage?: string;
  }>;
}): Promise<void> {
  const reqId = input.musicRequestId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const jobId = input.jobId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const normalizedStatus = input.jobStatus.toLowerCase() as
    | 'queued'
    | 'submitted'
    | 'processing'
    | 'completed'
    | 'failed'
    | 'cancelled';

  const requestStatus: SavedMusicRequestRecord['status'] =
    input.jobStatus === 'COMPLETED'
      ? 'completed'
      : input.jobStatus === 'FAILED'
      ? 'failed'
      : 'processing';

  await saveMusicRequestRecord(
    {
      requestId: reqId,
      ownerId: input.ownerId,
      title: clampStr(input.title || 'عمل ACE-Step 1.5', 160),
      workType: clampStr(input.productionType, 60),
      musicalStyle: clampStr(input.style, 60),
      approvedLyrics: input.lyrics.slice(0, 12000),
      stage: input.jobStatus === 'COMPLETED' ? 'completed' : 'generating',
      status: requestStatus,
      latestJobId: jobId,
      latestSummaryAr: clampStr(input.summaryAr, 1200),
    },
    false
  );

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'generationJobs', jobId), {
      ownerId: input.ownerId,
      userId: input.ownerId,
      musicRequestId: reqId,
      modelId: input.modelVersion,
      modelVersion: clampStr(input.modelVersion, 80),
      providerId: 'ace_step_1_5',
      providerName: `ACE-Step 1.5 (${input.modelVersion})`,
      providerMode: 'live',
      engineMode: 'real_ai',
      isTrueSinging: true,
      userApproved: true,
      paidGateEnabled: false,
      status: normalizedStatus,
      jobStatus: input.jobStatus,
      estimatedCostUsd: 0,
      actualCostUsd: 0,
      ...(typeof input.totalDurationMs === 'number'
        ? { totalDurationMs: Math.max(0, Math.round(input.totalDurationMs)) }
        : {}),
      promptSummary: clampStr(input.summaryAr, 2000),
      lyrics: input.lyrics.slice(0, 12000),
      style: clampStr(input.style, 80),
      vocalSettings: input.vocalSettings,
      musicSettings: input.musicSettings,
      audioUrls: input.audioUrls.slice(0, 6),
      ...(input.completedAt ? { completedAt: clampStr(input.completedAt, 40) } : {}),
      errorMessage: clampStr(input.errorMessage || '', 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const prev of input.previews) {
      const prevId = prev.previewId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      const prevStatus =
        prev.status === 'COMPLETED'
          ? 'ready'
          : prev.status === 'FAILED'
          ? 'failed'
          : prev.status === 'CANCELLED'
          ? 'cancelled'
          : prev.status === 'PROCESSING'
          ? 'processing'
          : prev.status === 'SUBMITTED'
          ? 'submitted'
          : 'queued';

      batch.set(doc(db, 'generationPreviews', prevId), {
        previewId: prevId,
        ownerId: input.ownerId,
        musicRequestId: reqId,
        jobId,
        slotNumber: prev.slot,
        variant: prev.variant,
        title: clampStr(input.title, 160),
        musicalStyle: clampStr(input.style, 60),
        providerId: 'ace_step_1_5',
        providerModel: input.modelVersion,
        engineMode: 'real_ai',
        isTrueSinging: prev.isRealAudioVerified,
        isTrueLyriaAudio: false,
        isMockTest: false,
        ...(prev.assetId ? { assetId: clampStr(prev.assetId, 128) } : {}),
        ...(prev.audioUrl ? { audioUrl: clampStr(prev.audioUrl, 300) } : {}),
        ...(prev.mimeType ? { mimeType: clampStr(prev.mimeType, 40) } : {}),
        ...(typeof prev.durationSec === 'number'
          ? { durationSec: Math.max(0, Math.min(600, prev.durationSec)) }
          : {}),
        ...(typeof prev.byteSize === 'number' ? { byteSize: Math.max(0, prev.byteSize) } : {}),
        estimatedCostUsd: 0,
        status: prevStatus,
        isSelected: false,
        explanationAr: clampStr(prev.errorMessage || input.summaryAr, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (prev.status === 'COMPLETED' && prev.isRealAudioVerified && prev.assetId) {
        const assetDocId = prev.assetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        batch.set(doc(db, 'audioAssets', assetDocId), {
          ownerId: input.ownerId,
          musicRequestId: reqId,
          jobId,
          assetId: assetDocId,
          providerId: 'ace_step_1_5',
          modelVersion: clampStr(input.modelVersion, 80),
          kind: 'preview',
          listeningOnly: true,
          mimeType: clampStr(prev.mimeType || 'audio/mpeg', 40),
          byteSize: Math.max(0, prev.byteSize || 0),
          ...(prev.sha256 ? { sha256: clampStr(prev.sha256, 128) } : {}),
          format: prev.mimeType === 'audio/wav' ? 'wav' : 'mp3',
          qualityLabel: 'ACE-Step 1.5 Preview (Listening Only)',
          durationSec: Math.max(1, prev.durationSec || 30),
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `generationJobs/${jobId}`);
  }
}

export async function deleteUserOwnedData(uid: string): Promise<void> {
  const collectionsToClean = [
    'projects',
    'lyrics',
    'generationJobs',
    'previews',
    'generationPreviews',
    'videoProjects',
    'notifications',
    'studioDrafts',
    'musicRequests',
    'promptVersions',
    'generationResults',
  ];
  try {
    for (const colName of collectionsToClean) {
      const snap = await getDocs(query(collection(db, colName), where('ownerId', '==', uid), limit(50)));
      for (const d of snap.docs) {
        await deleteDoc(doc(db, colName, d.id));
      }
    }
    try {
      await deleteDoc(doc(db, 'userPreferences', uid));
    } catch {
      // ignore if userPreferences doc does not exist
    }
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
