import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  DollarSign,
  ExternalLink,
  HardDrive,
  RefreshCw,
  Save,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { saveGenerationSettingsRecord } from '../services/firestoreService';
import { authFetch } from '../lib/authFetch';
import { AdminAceStepPanel } from './AdminAceStepPanel';

interface ParameterCap {
  key: string;
  labelAr: string;
  labelEn: string;
  support: 'direct' | 'prompt_approximated' | 'unsupported';
  noteAr: string;
  noteEn: string;
}

interface ProviderEntry {
  providerId: string;
  name: string;
  mode: 'real_ai' | 'hybrid_demo';
  isConfigured: boolean;
  requiresPaidApproval: boolean;
  supportsTrueMelodicSinging: boolean;
  outputQualityLabel: string;
  estimatedCostPerPreviewUsd: number;
  estimatedCostPerFullTrackUsd: number;
  commercialLicensingSummaryAr: string;
  officialDocsUrl: string;
  limitationsAr: string[];
  parameterSupport: ParameterCap[];
  enabled: boolean;
  isActive: boolean;
}

interface ComparisonRow {
  providerId: string;
  name: string;
  statusTag: string;
  statusLabelAr: string;
  arabicVocalSupport: string;
  gulfDialectSupport: string;
  customArabicLyrics: string;
  saudiShaylaSupport: string;
  traditionalPercussion: string;
  musicalStyleControl: string;
  vocalStyleControl: string;
  multiVersionSupport: string;
  outputDuration: string;
  audioQuality: string;
  commercialLicensing: string;
  apiAvailability: string;
  apiPricing: string;
  generationSpeed: string;
  usageRestrictions: string;
  officialDocsUrl: string;
  requiredCredentials: string;
}

interface EngineTelemetry {
  registry: {
    activeProviderId: string;
    providers: ProviderEntry[];
    comparisonMatrix: ComparisonRow[];
  };
  limits: {
    maxDurationSec: number;
    maxSimultaneousJobs: number;
    dailyUserQuota: number;
    maxRetriesPerPreview: number;
    audioRetentionHours: number;
  };
  storage: {
    storedAssetCount: number;
    totalMegabytes: number;
    retentionHours: number;
  };
  costs: {
    totalCostUsd: number;
    costPerRequestUsd: number;
    costPerPreviewUsd: number;
    costPerCompletedShaylaUsd: number;
    failedGenerationCostUsd: number;
    avgGenerationMs: number;
    totalJobs: number;
    completedJobsCount: number;
    activeJobsCount: number;
  };
  recentJobs: Array<{
    jobId: string;
    ownerId: string;
    title: string;
    providerId: string;
    engineMode: 'real_ai' | 'hybrid_demo';
    status: string;
    previewStatuses: Record<'A' | 'B' | 'C', string>;
    estimatedCostUsd: number;
    totalDurationMs: number;
    createdAt: string;
  }>;
  failedLogs: Array<{
    id: string;
    jobId: string;
    providerId: string;
    variant: string;
    error: string;
    estimatedLostCostUsd: number;
    timestamp: string;
  }>;
}

interface AdminMusicEnginePanelProps {
  adminEmail: string;
  adminUid: string;
  isAr: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AdminMusicEnginePanel: React.FC<AdminMusicEnginePanelProps> = ({
  adminEmail,
  adminUid,
  isAr,
  showToast,
}) => {
  const [telemetry, setTelemetry] = useState<EngineTelemetry | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [producerMockMode, setProducerMockMode] = useState<boolean>(false);
  const [producerMockAllowed, setProducerMockAllowed] = useState<boolean>(false);
  const [producerPaidLocked, setProducerPaidLocked] = useState<boolean>(true);
  const [preflight, setPreflight] = useState<{
    confirmedModelId: string;
    endpointUrl: string;
    paidGateEnabled: boolean;
    apiKeyConfigured: boolean;
    catalogProbe: {
      lyria4HttpStatus: number | null;
      lyria4VisibleInCatalog: boolean;
      probeNoteAr: string;
    };
    expectedPricing: { lyria4PerRequestUsd: number };
    callControl: {
      oneTimeTest: {
        enforced: boolean;
        status: 'locked' | 'armed' | 'consumed';
        callsUsed: number;
        maxCalls: number;
        remainingCalls: number;
        reasonAr?: string;
      };
      retryPolicy: {
        autoRetryPaidCalls: false;
        autoFallbackPaidModel: false;
        maxUpstreamAttemptsPerRequest: 1;
      };
    };
    readyForFirstRealProduction: boolean;
  } | null>(null);
  const [limitsDraft, setLimitsDraft] = useState({
    maxDurationSec: 36,
    maxSimultaneousJobs: 4,
    dailyUserQuota: 15,
    maxRetriesPerPreview: 0,
    audioRetentionHours: 48,
  });

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    try {
      const [resp, engResp, preflightResp] = await Promise.all([
        authFetch('/api/admin/music-engine'),
        authFetch('/api/producer/engine-settings').catch(() => null),
        authFetch('/api/producer/preflight').catch(() => null),
      ]);
      const json = await resp.json();
      if (!resp.ok || !json.telemetry) {
        throw new Error(json.error || 'تعذر تحميل بيانات محرك الموسيقى.');
      }
      setTelemetry(json.telemetry);
      setLimitsDraft(json.telemetry.limits);

      if (engResp && engResp.ok) {
        const engJson = await engResp.json();
        if (engJson?.ok && engJson.settings) {
          setProducerMockMode(Boolean(engJson.settings.mockModeEnabled));
          setProducerMockAllowed(Boolean(engJson.mockTestModeAllowed));
          setProducerPaidLocked(!engJson.settings.paidLyria4Enabled);
        }
      }

      if (preflightResp && preflightResp.ok) {
        const pfJson = await preflightResp.json();
        if (pfJson?.ok && pfJson.preflight) {
          setPreflight(pfJson.preflight);
        }
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'فشل تحميل بيانات المحرك', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const handleToggleProducerMockMode = async (nextEnabled: boolean) => {
    setSaving(true);
    try {
      const resp = await authFetch('/api/producer/engine-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mockModeEnabled: nextEnabled }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error(json.error || 'تعذر تحديث إعداد وضع Mock.');
      }
      setProducerMockMode(Boolean(json.settings.mockModeEnabled));
      showToast(
        nextEnabled
          ? isAr
            ? 'تم تفعيل وضع الاختبار المجاني Mock ($0) مع بقاء Lyria 4 المدفوع مقفلاً'
            : 'Free Mock QA mode enabled (Paid Lyria 4 remains locked)'
          : isAr
          ? 'تم إيقاف وضع Mock والعودة لوضع الاستعداد الآمن ($0)'
          : 'Mock QA mode disabled',
        'success'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'فشل تحديث إعداد Mock', 'error');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    loadTelemetry();
  }, [loadTelemetry]);

  const handleSaveLimits = async () => {
    setSaving(true);
    try {
      const resp = await authFetch('/api/admin/music-engine/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ limits: limitsDraft }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'تعذر حفظ الحدود التشغيلية.');
      setTelemetry(json.telemetry);

      // Persist generation settings to Firestore generationSettings collection
      await saveGenerationSettingsRecord({
        activeProviderId: json.telemetry.registry.activeProviderId,
        ...limitsDraft,
        updatedBy: adminUid,
      });

      showToast(
        isAr ? 'تم حفظ حدود التوليد وسياسة الاحتفاظ بالملفات الصوتية' : 'Generation limits saved',
        'success'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ الإعدادات', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectActiveProvider = async (providerId: string) => {
    setSaving(true);
    try {
      const resp = await authFetch('/api/admin/music-engine/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ activeProviderId: providerId }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'تعذر تفعيل المزود.');
      setTelemetry(json.telemetry);
      showToast(isAr ? 'تم تحديث المزود النشط بنجاح' : 'Active provider updated', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'يتطلب تفعيل هذا المزود مفتاح API مدفوعاً', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !telemetry) {
    return (
      <div className="rounded-lg border border-[#262A36] bg-[#12141B] p-8 text-center text-xs text-[#A9A295]">
        {isAr ? 'جاري تحميل محرك التوليد الموسيقي وبيانات التكلفة...' : 'Loading Phase 2 music engine telemetry...'}
      </div>
    );
  }

  if (!telemetry) return null;

  return (
    <div className="space-y-6">
      {/* 0. Independent ACE-Step 1.5 Management Console (SHEELATI AI MUSIC ENGINE) */}
      <AdminAceStepPanel isAr={isAr} showToast={showToast} />

      {/* 1. Paid Provider Gate Notice & Free Mock QA Mode Control */}
      <div className="rounded-lg border border-[#D4A853]/50 bg-[#181B24] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#D4A853] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#F5F2EB]">
                {isAr
                  ? 'إعدادات محرك الإنتاج وبوابة حماية Google Lyria 4 المدفوع ($0)'
                  : 'Production Engine Settings & Paid Lyria 4 Gate'}
              </h3>
              <p className="text-xs text-[#A9A295] leading-relaxed">
                {isAr
                  ? 'محرك Google Lyria 4 مربوط برمجياً ومقفل افتراضياً (LYRIA_4_PAID_ENABLED=false) ولن يستهلك أي رصيد مدفوع دون موافقتك الصريحة. يمكنك التحكم في وضع الاختبار المجاني Mock QA ($0) مع عزل كامل عن المعاينات الحقيقية الثلاث.'
                  : 'Google Lyria 4 is wired and locked by default (LYRIA_4_PAID_ENABLED=false). Toggle free Mock QA sandbox mode below without consuming real preview quota or paid credits.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadTelemetry}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#262A36] hover:border-[#D4A853] text-xs text-[#F5F2EB] shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D4A853]" />
            <span>{isAr ? 'تحديث البيانات' : 'Refresh'}</span>
          </button>
        </div>

        {preflight && (
          <div className="rounded-lg border border-[#262A36] bg-[#10131C] p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-[#F5F2EB]">
                {isAr
                  ? 'فحص جاهزية Google Lyria 4 ($0 — بدون استهلاك رصيد) وحارس التجربة الواحدة'
                  : 'Google Lyria 4 Preflight ($0 Read-Only) & One-Time Test Guard'}
              </p>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#181B24] border border-[#262A36] text-[#D4A853]">
                {preflight.confirmedModelId} · ${preflight.expectedPricing.lyria4PerRequestUsd.toFixed(2)}/req
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
              <div className="rounded bg-[#151823] border border-[#232735] p-2.5 space-y-0.5">
                <p className="text-[#8E93A3]">{isAr ? 'فحص كتالوج API ($0)' : 'Catalog Probe ($0)'}</p>
                <p className="font-mono text-[#F5F2EB]">
                  {preflight.catalogProbe.lyria4VisibleInCatalog
                    ? `HTTP ${preflight.catalogProbe.lyria4HttpStatus} · models/lyria-4`
                    : `HTTP ${preflight.catalogProbe.lyria4HttpStatus ?? 'N/A'}`}
                </p>
              </div>
              <div className="rounded bg-[#151823] border border-[#232735] p-2.5 space-y-0.5">
                <p className="text-[#8E93A3]">{isAr ? 'حارس التجربة الواحدة (One-Time Test)' : 'One-Time Test Guard'}</p>
                <p className="font-mono text-[#F5F2EB]">
                  {preflight.callControl.oneTimeTest.status.toUpperCase()} ({preflight.callControl.oneTimeTest.callsUsed}/
                  {preflight.callControl.oneTimeTest.maxCalls})
                </p>
              </div>
              <div className="rounded bg-[#151823] border border-[#232735] p-2.5 space-y-0.5">
                <p className="text-[#8E93A3]">{isAr ? 'سياسة إعادة المحاولة المدفوعة' : 'Paid Retry Policy'}</p>
                <p className="font-mono text-emerald-300">
                  {isAr ? 'ممنوعة تلقائياً (1 محاولة فقط)' : 'Auto-Retry OFF (max 1)'}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-[#A9A295] leading-relaxed">
              {preflight.catalogProbe.probeNoteAr}
            </p>
          </div>
        )}

        {producerMockAllowed && producerPaidLocked && (
          <div className="rounded-lg border border-[#2A3042] bg-[#10131C] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-[#F5F2EB]">
                {isAr
                  ? `وضع اختبار الواجهات وحالات النظام Mock UI ($0): ${producerMockMode ? 'مفعّل' : 'متوقف (الافتراضي الآمن)'}`
                  : `UI & State-Machine Mock Mode ($0): ${producerMockMode ? 'Enabled' : 'Disabled (Safe Default)'}`}
              </p>
              <p className="text-[11px] text-[#8E93A3]">
                {isAr
                  ? 'مخصص لاختبار الواجهات وانتقال الحالات ونسخ البرومبت فقط دون تشغيل أي صوت اصطناعي أو نغمات اختبار ودون استدعاء Google API.'
                  : 'For UI & state-transition testing only — zero synthetic audio tones, zero Google API calls, and zero real preview quota usage.'}
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleToggleProducerMockMode(!producerMockMode)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                producerMockMode
                  ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-[#D4A853] text-[#0B0C10] hover:bg-[#E5C17A]'
              }`}
            >
              {producerMockMode
                ? isAr
                  ? 'إيقاف وضع Mock'
                  : 'Disable Mock Mode'
                : isAr
                ? 'تفعيل وضع Mock ($0)'
                : 'Enable Mock Mode ($0)'}
            </button>
          </div>
        )}
      </div>

      {/* 2. Cost Control & Performance KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            label: isAr ? 'تكلفة الطلب الواحد' : 'Cost / Request',
            value: `$${telemetry.costs.costPerRequestUsd.toFixed(4)}`,
            sub: `${telemetry.costs.totalJobs} ${isAr ? 'عملية' : 'jobs'}`,
            icon: DollarSign,
          },
          {
            label: isAr ? 'تكلفة المعاينة الواحدة' : 'Cost / Preview',
            value: `$${telemetry.costs.costPerPreviewUsd.toFixed(4)}`,
            sub: isAr ? 'لكل نسخة A/B/C' : 'per A/B/C clip',
            icon: Cpu,
          },
          {
            label: isAr ? 'تكلفة الشيلة المكتملة' : 'Cost / Completed',
            value: `$${telemetry.costs.costPerCompletedShaylaUsd.toFixed(4)}`,
            sub: `${telemetry.costs.completedJobsCount} ${isAr ? 'مكتملة' : 'completed'}`,
            icon: CheckCircle2,
          },
          {
            label: isAr ? 'تكاليف الفشل المهدرة' : 'Failed Costs',
            value: `$${telemetry.costs.failedGenerationCostUsd.toFixed(4)}`,
            sub: `${telemetry.failedLogs.length} ${isAr ? 'إخفاق' : 'failures'}`,
            icon: AlertTriangle,
          },
          {
            label: isAr ? 'التخزين الخاص ومتوسط السرعة' : 'Private Storage & Speed',
            value: `${telemetry.storage.totalMegabytes} MB`,
            sub: `${telemetry.storage.storedAssetCount} ${isAr ? 'ملف' : 'files'} · ${(
              telemetry.costs.avgGenerationMs / 1000
            ).toFixed(1)}s`,
            icon: HardDrive,
          },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-lg border border-[#262A36] bg-[#12141B] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[#A9A295]">
              <span className="text-[11px]">{kpi.label}</span>
              <kpi.icon className="w-3.5 h-3.5 text-[#D4A853]" />
            </div>
            <p className="font-mono text-lg font-bold text-[#F5F2EB] tabular-nums">{kpi.value}</p>
            <p className="text-[11px] text-[#7D8291]">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* 3. Modular Provider Adapters Control */}
      <div className="rounded-lg border border-[#262A36] bg-[#12141B] p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#F5F2EB] flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#D4A853]" />
            <span>{isAr ? 'محوّلات مزودي الموسيقى بالذكاء الاصطناعي (Modular Adapters)' : 'Modular AI Music Provider Adapters'}</span>
          </h3>
          <p className="text-xs text-[#A9A295] mt-1">
            {isAr
              ? 'يمكن التبديل بين المزودين دون إعادة بناء التطبيق. يتم عرض قدرات كل مزود وحدوده بشفافية كاملة.'
              : 'Switch providers at runtime without rebuilding. Capabilities and limitations are disclosed honestly.'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {telemetry.registry.providers.map((prov) => (
            <div
              key={prov.providerId}
              className={`rounded-lg border p-4 flex flex-col justify-between space-y-4 ${
                prov.isActive
                  ? 'bg-[#181B24] border-[#D4A853]'
                  : 'bg-[#0B0C10] border-[#262A36]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[#F5F2EB]">{prov.name}</h4>
                    <span className="font-mono text-[10px] text-[#A9A295]">{prov.providerId}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      prov.isActive
                        ? 'bg-[#D4A853]/20 text-[#D4A853]'
                        : prov.isConfigured
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-[#1B1F2B] text-[#A9A295]'
                    }`}
                  >
                    {prov.isActive
                      ? isAr
                        ? 'نشط الآن'
                        : 'ACTIVE'
                      : prov.isConfigured
                      ? isAr
                        ? 'جاهز'
                        : 'READY'
                      : isAr
                      ? 'بانتظار الاعتماد/المفتاح'
                      : 'LOCKED'}
                  </span>
                </div>

                <div className="text-[11px] space-y-1 text-[#A9A295]">
                  <p>
                    <strong className="text-[#F5F2EB]">{isAr ? 'النمط:' : 'Mode:'}</strong>{' '}
                    {prov.supportsTrueMelodicSinging
                      ? isAr
                        ? 'غناء لحني كامل بالذكاء الاصطناعي (Real AI)'
                        : 'Full Real AI Singing'
                      : isAr
                      ? 'هجين (إلقاء شعري TTS + توزيع خليجي DSP)'
                      : 'Hybrid (Arabic TTS + Gulf DSP)'}
                  </p>
                  <p>
                    <strong className="text-[#F5F2EB]">{isAr ? 'التكلفة التقديرية:' : 'Est. Cost:'}</strong>{' '}
                    <span className="font-mono text-[#D4A853]">
                      ${prov.estimatedCostPerPreviewUsd}/preview
                    </span>{' '}
                    · {prov.outputQualityLabel}
                  </p>
                  <p className="leading-relaxed">{prov.commercialLicensingSummaryAr}</p>
                </div>

                <ul className="space-y-1 pt-2 border-t border-[#262A36] text-[11px] text-[#8E93A3]">
                  {prov.limitationsAr.slice(0, 2).map((lim, idx) => (
                    <li key={idx}>• {lim}</li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#262A36]">
                <a
                  href={prov.officialDocsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#A9A295] hover:text-[#D4A853]"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>{isAr ? 'التوثيق الرسمي' : 'Official Docs'}</span>
                </a>
                <button
                  type="button"
                  disabled={saving || prov.isActive || !prov.isConfigured}
                  onClick={() => handleSelectActiveProvider(prov.providerId)}
                  className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                    prov.isActive
                      ? 'bg-[#D4A853]/20 text-[#D4A853] cursor-default'
                      : prov.isConfigured
                      ? 'bg-[#D4A853] text-[#0B0C10] hover:bg-[#E5C17A] cursor-pointer'
                      : 'bg-[#1A1D28] text-[#666B7A] cursor-not-allowed'
                  }`}
                >
                  {prov.isActive
                    ? isAr
                      ? 'المزود النشط'
                      : 'Active'
                    : prov.isConfigured
                    ? isAr
                      ? 'تعيين كنشط'
                      : 'Set Active'
                    : isAr
                    ? 'يتطلب موافقة مدفوعة'
                    : 'Needs Approval'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Generation Limits, Retry Policy & Retention Controls */}
      <div className="rounded-lg border border-[#262A36] bg-[#12141B] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#F5F2EB] flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#D4A853]" />
              <span>{isAr ? 'حدود التوليد، سياسة إعادة المحاولة، والاحتفاظ بالملفات الخاصة' : 'Generation Limits, Retries & Retention Policy'}</span>
            </h3>
            <p className="text-xs text-[#A9A295] mt-0.5">
              {isAr
                ? 'تُطبق هذه القيود فورياً على الخادم وتُحفظ في قاعدة البيانات لحماية الميزانية ومنع إساءة الاستخدام.'
                : 'Enforced server-side immediately and persisted in Firestore generationSettings.'}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveLimits}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E5C17A] text-[#0B0C10] text-xs font-bold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ الحدود والسياسة' : 'Save Limits'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            { key: 'maxDurationSec' as const, label: isAr ? 'أقصى مدة للمعاينة (ث)' : 'Max Preview Sec', min: 15, max: 180 },
            { key: 'maxSimultaneousJobs' as const, label: isAr ? 'أقصى توليد متزامن' : 'Max Concurrent Jobs', min: 1, max: 20 },
            { key: 'dailyUserQuota' as const, label: isAr ? 'الحصة اليومية للمستخدم' : 'Daily User Quota', min: 1, max: 200 },
            { key: 'maxRetriesPerPreview' as const, label: isAr ? 'إعادة المحاولة التلقائية' : 'Auto Retries / Preview', min: 0, max: 3 },
            { key: 'audioRetentionHours' as const, label: isAr ? 'حفظ المعاينات (ساعة)' : 'Retention (Hours)', min: 1, max: 720 },
          ].map((field) => (
            <div key={field.key}>
              <label className="block text-[11px] text-[#A9A295] mb-1">{field.label}</label>
              <input
                type="number"
                min={field.min}
                max={field.max}
                value={limitsDraft[field.key]}
                onChange={(e) =>
                  setLimitsDraft((prev) => ({ ...prev, [field.key]: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 rounded-lg border border-[#262A36] bg-[#0B0C10] font-mono text-sm text-[#F5F2EB]"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 5. 15-Criteria AI Music Provider Comparison Table */}
      <div className="rounded-lg border border-[#262A36] bg-[#12141B] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#262A36]">
          <h3 className="text-sm font-bold text-[#F5F2EB]">
            {isAr
              ? 'مقارنة مزودي توليد الموسيقى بالذكاء الاصطناعي (15 معياراً فنياً وتجارياً)'
              : 'AI Music Generation Provider Comparison Matrix (15 Criteria)'}
          </h3>
          <p className="text-xs text-[#A9A295] mt-0.5">
            {isAr
              ? 'تقييم واقعي مبني على التوثيق الرسمي وشروط الترخيص التجاري لـ SaaS بدون افتراضات تسويقية.'
              : 'Factual evaluation grounded in official developer documentation and commercial SaaS licensing.'}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start min-w-[1040px]">
            <thead className="bg-[#0F1117] text-[#A9A295] border-b border-[#262A36]">
              <tr>
                <th className="px-3.5 py-3 text-start font-semibold">المزود والحالة</th>
                <th className="px-3.5 py-3 text-start font-semibold">الغناء العربي واللهجة الخليجية</th>
                <th className="px-3.5 py-3 text-start font-semibold">الشيلة والإيقاع التراثي</th>
                <th className="px-3.5 py-3 text-start font-semibold">المدة والجودة والسرعة</th>
                <th className="px-3.5 py-3 text-start font-semibold">توافر API والتسعير</th>
                <th className="px-3.5 py-3 text-start font-semibold">الترخيص التجاري والقيود</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262A36]">
              {telemetry.registry.comparisonMatrix.map((row) => (
                <tr key={row.providerId} className="hover:bg-[#161923] align-top">
                  <td className="px-3.5 py-3 space-y-1 max-w-[200px]">
                    <p className="font-bold text-[#F5F2EB]">{row.name}</p>
                    <p className="text-[11px] text-[#D4A853]">{row.statusLabelAr}</p>
                    <a
                      href={row.officialDocsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-[#A9A295] hover:text-[#F5F2EB]"
                    >
                      <ExternalLink className="w-2.5 h-2.5" />
                      <span>Docs</span>
                    </a>
                  </td>
                  <td className="px-3.5 py-3 space-y-1 text-[#C5C0B6] max-w-[210px]">
                    <p>{row.arabicVocalSupport}</p>
                    <p className="text-[11px] text-[#8E93A3]">{row.gulfDialectSupport}</p>
                    <p className="text-[11px] text-[#8E93A3]">{row.customArabicLyrics}</p>
                  </td>
                  <td className="px-3.5 py-3 space-y-1 text-[#C5C0B6] max-w-[210px]">
                    <p>{row.saudiShaylaSupport}</p>
                    <p className="text-[11px] text-[#8E93A3]">{row.traditionalPercussion}</p>
                    <p className="text-[11px] text-[#8E93A3]">{row.vocalStyleControl}</p>
                  </td>
                  <td className="px-3.5 py-3 space-y-1 text-[#C5C0B6] max-w-[180px]">
                    <p>{row.outputDuration}</p>
                    <p className="text-[11px] text-[#8E93A3]">{row.audioQuality}</p>
                    <p className="text-[11px] text-[#8E93A3]">{row.generationSpeed}</p>
                  </td>
                  <td className="px-3.5 py-3 space-y-1 text-[#C5C0B6] max-w-[200px]">
                    <p>{row.apiAvailability}</p>
                    <p className="text-[11px] font-mono text-[#D4A853]">{row.apiPricing}</p>
                    <p className="text-[11px] text-[#8E93A3]">{row.requiredCredentials}</p>
                  </td>
                  <td className="px-3.5 py-3 space-y-1 text-[#C5C0B6] max-w-[220px]">
                    <p>{row.commercialLicensing}</p>
                    <p className="text-[11px] text-[#8E93A3]">{row.usageRestrictions}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Live Generation Jobs & Failed Requests Monitor */}
      <div className="rounded-lg border border-[#262A36] bg-[#12141B] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#262A36] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#F5F2EB] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#D4A853]" />
            <span>
              {isAr
                ? `سجل مهام التوليد المباشرة على الخادم (${telemetry.recentJobs.length})`
                : `Live Server Generation Jobs (${telemetry.recentJobs.length})`}
            </span>
          </h3>
          <span className="font-mono text-xs text-[#A9A295]">
            {isAr ? `العمليات النشطة: ${telemetry.costs.activeJobsCount}` : `Active: ${telemetry.costs.activeJobsCount}`}
          </span>
        </div>
        {telemetry.recentJobs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#A9A295]">
            {isAr
              ? 'لا توجد عمليات توليد مسجلة في هذه الجلسة بعد. ستظهر كل عملية توليد جديدة هنا فورياً مع التكلفة وحالة النسخ أ/ب/ج.'
              : 'No generation jobs recorded in this server session yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#0F1117] text-[#A9A295] border-b border-[#262A36]">
                <tr>
                  <th className="px-4 py-3 text-start">Job ID</th>
                  <th className="px-4 py-3 text-start">{isAr ? 'العنوان والمزود' : 'Title & Provider'}</th>
                  <th className="px-4 py-3 text-start">{isAr ? 'حالة المعاينات أ/ب/ج' : 'A/B/C Status'}</th>
                  <th className="px-4 py-3 text-start">{isAr ? 'الزمن والتكلفة' : 'Time & Cost'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A36]">
                {telemetry.recentJobs.map((j) => (
                  <tr key={j.jobId} className="hover:bg-[#161923]">
                    <td className="px-4 py-3 font-mono text-[#D4A853]">{j.jobId}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#F5F2EB]">{j.title}</p>
                      <p className="text-[11px] text-[#A9A295]">{j.providerId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        {(['A', 'B', 'C'] as const).map((v) => (
                          <span
                            key={v}
                            className={`px-1.5 py-0.5 rounded ${
                              j.previewStatuses[v] === 'ready'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : j.previewStatuses[v] === 'failed'
                                ? 'bg-red-500/15 text-red-300'
                                : 'bg-[#1B1F2B] text-[#A9A295]'
                            }`}
                          >
                            {v}:{j.previewStatuses[v]}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#A9A295] tabular-nums">
                      {(j.totalDurationMs / 1000).toFixed(1)}s · ${j.estimatedCostUsd.toFixed(4)}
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
