import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Loader2,
  Play,
  Power,
  RefreshCw,
  Server,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { authFetch } from '../lib/authFetch';
import { AceStepHealthClient, AceStepJobClient } from './producer/AceStepStudioPanel';

interface AdminAceStepStatusResponse {
  aceStep: {
    providerId: 'ace_step_1_5';
    enabled: boolean;
    health: AceStepHealthClient & {
      gpuMetrics?: {
        available: boolean;
        deviceName?: string;
        vramUsedMb?: number;
        vramTotalMb?: number;
        utilizationPercent?: number;
      };
    };
    stats: {
      totalJobs: number;
      successCount: number;
      failureCount: number;
      cancelledCount: number;
      avgGenerationMs: number;
      lastJobId?: string;
      lastJobStatus?: string;
      lastGenerationAt?: string;
      lastError?: string;
    };
    queue: {
      activeCount: number;
      queuedCount: number;
      maxConcurrency: number;
      maxQueueDepth: number;
    };
    lastJob: AceStepJobClient | null;
    recentJobs: AceStepJobClient[];
  };
}

interface AdminAceStepPanelProps {
  isAr: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AdminAceStepPanel: React.FC<AdminAceStepPanelProps> = ({ isAr, showToast }) => {
  const [statusData, setStatusData] = useState<AdminAceStepStatusResponse['aceStep'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyToggle, setBusyToggle] = useState(false);
  const [busyPing, setBusyPing] = useState(false);
  const [busyTestGen, setBusyTestGen] = useState(false);
  const [testGenJob, setTestGenJob] = useState<AceStepJobClient | null>(null);
  const [testGenError, setTestGenError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch('/api/admin/music-engine/status');
      const json = await resp.json();
      if (resp.ok && json?.ok && json.status?.aceStep) {
        setStatusData(json.status.aceStep);
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Poll admin live test job if running
  useEffect(() => {
    if (!testGenJob) return;
    if (
      testGenJob.status === 'COMPLETED' ||
      testGenJob.status === 'FAILED' ||
      testGenJob.status === 'CANCELLED'
    ) {
      return;
    }
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const resp = await authFetch(`/api/music-engine/jobs/${testGenJob.jobId}`);
        if (!resp.ok) return;
        const json = await resp.json();
        if (!cancelled && json?.ok && json.job) {
          setTestGenJob(json.job);
          if (json.job.status === 'COMPLETED' || json.job.status === 'FAILED') {
            loadStatus();
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [testGenJob, loadStatus]);

  const handleToggleEnabled = async () => {
    if (!statusData) return;
    setBusyToggle(true);
    try {
      const next = !statusData.enabled;
      const resp = await authFetch('/api/admin/music-engine/ace-step/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error(json.error || 'تعذر تغيير حالة المحرك.');
      }
      await loadStatus();
      showToast(
        next ? 'تم تفعيل محرك ACE-Step 1.5 في الاستوديو الذكي.' : 'تم إيقاف محرك ACE-Step 1.5.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل تحديث حالة المحرك', 'error');
    } finally {
      setBusyToggle(false);
    }
  };

  const handleTestConnection = async () => {
    setBusyPing(true);
    try {
      const resp = await authFetch('/api/admin/music-engine/ace-step/test-connection', {
        method: 'POST',
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error(json.error || 'تعذر تنفيذ اختبار الاتصال.');
      }
      await loadStatus();
      if (json.health?.connected) {
        showToast(
          `تم الاتصال بخادم ACE-Step 1.5 بنجاح (${json.health.latencyMs ?? 0}ms).`,
          'success'
        );
      } else {
        showToast(
          json.health?.errorDetail || 'خادم ACE-Step 1.5 غير متصل حالياً.',
          'error'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل اختبار الاتصال', 'error');
    } finally {
      setBusyPing(false);
    }
  };

  const handleTestGenerate = async () => {
    setBusyTestGen(true);
    setTestGenError(null);
    setTestGenJob(null);
    try {
      const resp = await authFetch('/api/admin/music-engine/ace-step/test-generate', {
        method: 'POST',
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        const msg = json.error || 'تعذر تشغيل اختبار التوليد الحي.';
        setTestGenError(msg);
        showToast(msg, 'error');
        return;
      }
      setTestGenJob(json.job);
      showToast('تم إرسال مهمة اختبار توليد صوت حقيقي إلى خادم ACE-Step 1.5.', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.';
      setTestGenError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyTestGen(false);
    }
  };

  if (loading && !statusData) {
    return (
      <div className="rounded-lg border border-[#262A36] bg-[#12141B] p-6 text-xs text-[#A9A295]">
        جارٍ تحميل حالة محرك ACE-Step 1.5...
      </div>
    );
  }

  if (!statusData) return null;

  const { health, stats, queue, lastJob } = statusData;
  const isConnected = health.connected;

  return (
    <div className="rounded-xl border border-[#D4A853]/45 bg-[#12151F] p-5 space-y-4">
      {/* Header + Actions */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Cpu className="w-5 h-5 text-[#D4A853]" />
            <h3 className="text-sm sm:text-base font-bold text-[#F5F2EB]">
              {isAr
                ? 'إدارة محرك ACE-Step 1.5 المستقل (SHEELATI AI MUSIC ENGINE)'
                : 'ACE-Step 1.5 Independent Engine Management'}
            </h3>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded border text-[11px] font-bold ${
                isConnected
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                  : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
              }`}
            >
              {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span>{health.statusLabelAr}</span>
            </span>
          </div>
          <p className="text-xs text-[#A9A295] leading-relaxed">
            {health.license} · المستودع الرسمي:{' '}
            <a
              href={health.officialRepoUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[#D4A853] hover:underline inline-flex items-center gap-1"
            >
              <span>ACE-Music/ACE-Step-1.5</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busyToggle}
            onClick={handleToggleEnabled}
            className={`px-3.5 py-2 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              statusData.enabled
                ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200 hover:bg-emerald-950/50'
                : 'border-[#33384A] bg-[#181C28] text-[#A9A295] hover:text-[#F5F2EB]'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{statusData.enabled ? 'مفعّل (إيقاف)' : 'متوقف (تفعيل)'}</span>
          </button>

          <button
            type="button"
            disabled={busyPing}
            onClick={handleTestConnection}
            className="px-3.5 py-2 rounded-lg border border-[#2C3245] bg-[#161A26] hover:border-[#D4A853] text-xs font-bold text-[#F5F2EB] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#D4A853] ${busyPing ? 'animate-spin' : ''}`} />
            <span>اختبار الاتصال الفعلي</span>
          </button>

          <button
            type="button"
            disabled={busyTestGen}
            onClick={handleTestGenerate}
            className="px-3.5 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E5C17A] text-[#0B0C10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {busyTestGen ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>اختبار توليد صوت حقيقي</span>
          </button>
        </div>
      </div>

      {/* Key Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="rounded-lg bg-[#0B0D14] border border-[#1E2230] p-3 space-y-1">
          <p className="text-[11px] text-[#8E93A3]">إصدار النموذج</p>
          <p className="font-mono font-bold text-[#F5F2EB]">{health.modelVersion}</p>
          <p className="text-[10px] text-[#8E93A3]">
            {health.loadedModels && health.loadedModels.length > 0
              ? `محمّل: ${health.loadedModels.join(', ')}`
              : 'MIT Open-Source'}
          </p>
        </div>

        <div className="rounded-lg bg-[#0B0D14] border border-[#1E2230] p-3 space-y-1">
          <p className="text-[11px] text-[#8E93A3]">نقطة API (مُقنَّعة بأمان)</p>
          <p className="font-mono font-bold text-[#D4A853] truncate" title={health.endpointMasked}>
            {health.endpointMasked}
          </p>
          <p className="text-[10px] text-[#8E93A3]">
            {typeof health.latencyMs === 'number' ? `زمن الاستجابة: ${health.latencyMs}ms` : 'المفاتيح بالخادم فقط'}
          </p>
        </div>

        <div className="rounded-lg bg-[#0B0D14] border border-[#1E2230] p-3 space-y-1">
          <p className="text-[11px] text-[#8E93A3]">النجاح / الفشل</p>
          <p className="font-mono font-bold text-[#F5F2EB] tabular-nums">
            <span className="text-emerald-300">{stats.successCount}</span> /{' '}
            <span className="text-red-300">{stats.failureCount}</span>
          </p>
          <p className="text-[10px] text-[#8E93A3]">
            إجمالي: {stats.totalJobs} · قائمة الانتظار: {queue.queuedCount}
          </p>
        </div>

        <div className="rounded-lg bg-[#0B0D14] border border-[#1E2230] p-3 space-y-1">
          <p className="text-[11px] text-[#8E93A3]">متوسط زمن التوليد</p>
          <p className="font-mono font-bold text-[#F5F2EB] tabular-nums">
            {stats.avgGenerationMs > 0 ? `${(stats.avgGenerationMs / 1000).toFixed(1)}s` : '—'}
          </p>
          <p className="text-[10px] text-[#8E93A3]">
            آخر مهمة: {lastJob ? lastJob.status : 'لا يوجد بعد'}
          </p>
        </div>

        <div className="rounded-lg bg-[#0B0D14] border border-[#1E2230] p-3 space-y-1">
          <p className="text-[11px] text-[#8E93A3] flex items-center gap-1">
            <Server className="w-3 h-3 text-[#D4A853]" />
            <span>استهلاك GPU</span>
          </p>
          <p className="font-mono font-bold text-[#F5F2EB] truncate">
            {health.gpuMetrics?.available
              ? health.gpuMetrics.deviceName || 'GPU Active'
              : 'غير متوفر'}
          </p>
          <p className="text-[10px] text-[#8E93A3]">
            {health.gpuMetrics?.vramUsedMb && health.gpuMetrics?.vramTotalMb
              ? `VRAM ${health.gpuMetrics.vramUsedMb}/${health.gpuMetrics.vramTotalMb} MB`
              : 'يُعرض عند توفر /health GPU'}
          </p>
        </div>
      </div>

      {/* Operating Cost & Disconnected Honest Remediation */}
      <div className="rounded-lg bg-[#0B0D14] border border-[#1E2230] p-3.5 text-xs space-y-1.5">
        <p className="text-[#CFCBC2]">
          <strong className="text-[#F5F2EB]">التكلفة التشغيلية التقديرية:</strong>{' '}
          {health.estimatedOperatingCostNoteAr}
        </p>
        {!isConnected && (
          <div className="flex items-start gap-2 text-amber-200 pt-1">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
            <p className="leading-relaxed">
              {health.remediationAr}
              {health.errorDetail ? ` (${health.errorDetail})` : ''}
            </p>
          </div>
        )}
      </div>

      {/* Live Test Generation Feedback */}
      {testGenError && (
        <div className="rounded-lg border border-red-500/40 bg-red-950/25 p-3 text-xs text-red-200">
          <strong>نتيجة اختبار التوليد الحي:</strong> {testGenError}
        </div>
      )}

      {testGenJob && (
        <div className="rounded-lg border border-[#2A3042] bg-[#0B0D14] p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#F5F2EB] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#D4A853]" />
              <span>مهمة اختبار التوليد الحي: {testGenJob.jobId}</span>
            </span>
            <span className="font-mono text-[#D4A853]">{testGenJob.status}</span>
          </div>
          {testGenJob.status === 'COMPLETED' && testGenJob.audioUrls.length > 0 && (
            <p className="text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>تم استلام ملف صوتي حقيقي والتحقق منه بنجاح ({testGenJob.audioUrls[0]}).</span>
            </p>
          )}
          {testGenJob.errorMessage && <p className="text-red-300">{testGenJob.errorMessage}</p>}
        </div>
      )}
    </div>
  );
};
