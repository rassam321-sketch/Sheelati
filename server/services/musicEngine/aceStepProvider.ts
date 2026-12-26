import {
  AceStepEngineeredPrompt,
  AceStepModelVersion,
  ProviderGpuMetrics,
} from './types';
import { verifyRealAudioBuffer } from './audioPostProcessor';

/**
 * Official ACE-Step 1.5 Provider (SHEELATI AI MUSIC ENGINE)
 *
 * Official Repository: https://github.com/ACE-Music/ACE-Step-1.5 (successor to ace-step/ACE-Step)
 * License: MIT
 * Official FastAPI REST Server (`uv run acestep-api`, default port 8001):
 *   - GET  /health
 *   - GET  /v1/models
 *   - POST /release_task
 *   - POST /query_result
 *   - GET  /v1/audio?path=<encoded_audio_path>
 *
 * Strictly enforces:
 *   - Server-side env vars ONLY (`ACESTEP_API_BASE_URL`, `ACESTEP_API_KEY`, `ACESTEP_MODEL_VERSION`, `ACESTEP_TIMEOUT_MS`).
 *   - ZERO mock/synthetic audio generation.
 *   - ZERO automatic fallback to Lyria 4 or another model version.
 *   - ZERO fabricated progress percentages.
 *   - SSRF protection blocking cloud metadata IPs and non-HTTP(S) schemes.
 */

export const ACESTEP_OFFICIAL_REPO_URL = 'https://github.com/ACE-Music/ACE-Step-1.5';
export const ACESTEP_LICENSE = 'MIT License (Open-Source, Commercial Use Permitted)';

const ALLOWED_ACESTEP_VERSIONS: AceStepModelVersion[] = [
  'acestep-v15-turbo',
  'acestep-v15-sft',
  'acestep-v15-base',
];

export interface AceStepEnvConfig {
  baseUrl: string;
  endpointMasked: string;
  apiKeyConfigured: boolean;
  modelVersion: AceStepModelVersion;
  timeoutMs: number;
  pollIntervalMs: number;
  envEnabledDefault: boolean;
  configured: boolean;
  validationError?: string;
}

export class AceStepProviderError extends Error {
  code: string;
  httpStatus?: number;
  retryable: boolean;

  constructor(code: string, message: string, options?: { httpStatus?: number; retryable?: boolean }) {
    super(message);
    this.name = 'AceStepProviderError';
    this.code = code;
    this.httpStatus = options?.httpStatus;
    this.retryable = Boolean(options?.retryable);
  }
}

/**
 * Validates server-configured ACE-Step base URL against non-HTTP(S) schemes and cloud metadata endpoints.
 */
export function validateAceStepBaseUrl(rawUrl: string): {
  ok: true;
  normalizedUrl: string;
  maskedUrl: string;
} | {
  ok: false;
  reason: string;
} {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { ok: false, reason: 'متغير البيئة ACESTEP_API_BASE_URL غير مضبوط على الخادم.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'رابط خادم ACE-Step 1.5 (ACESTEP_API_BASE_URL) غير صالح.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'يجب أن يبدأ رابط ACE-Step بـ http:// أو https:// فقط.' };
  }

  // Never allow embedded credentials in URL (must use ACESTEP_API_KEY header)
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'يُمنع وضع كلمات المرور داخل الرابط؛ استخدم ACESTEP_API_KEY.' };
  }

  const host = parsed.hostname.toLowerCase();
  // Always block cloud metadata services (AWS/GCP/Azure link-local metadata endpoints)
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host === 'metadata.goog' ||
    host.startsWith('169.254.')
  ) {
    return { ok: false, reason: 'العنوان محجوب لأسباب أمنية (SSRF Protection).' };
  }

  // Mask path/port cleanly for Admin UI display without leaking any sensitive tokens
  const maskedHost =
    host === '127.0.0.1' || host === 'localhost'
      ? `${parsed.protocol}//${host}${parsed.port ? `:${parsed.port}` : ''}`
      : `${parsed.protocol}//${host.length > 6 ? `${host.slice(0, 4)}***${host.slice(-4)}` : '***'}${parsed.port ? `:${parsed.port}` : ''}`;

  return {
    ok: true,
    normalizedUrl: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, ''),
    maskedUrl: maskedHost,
  };
}

export function getAceStepEnvConfig(): AceStepEnvConfig {
  const rawUrl = (process.env.ACESTEP_API_BASE_URL || '').trim();
  const rawKey = (process.env.ACESTEP_API_KEY || '').trim();
  const rawModel = (process.env.ACESTEP_MODEL_VERSION || 'acestep-v15-turbo').trim() as AceStepModelVersion;
  const modelVersion: AceStepModelVersion = ALLOWED_ACESTEP_VERSIONS.includes(rawModel)
    ? rawModel
    : 'acestep-v15-turbo';

  const parsedTimeout = Number(process.env.ACESTEP_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(parsedTimeout)
    ? Math.max(15_000, Math.min(480_000, Math.round(parsedTimeout)))
    : 180_000;

  const parsedPoll = Number(process.env.ACESTEP_POLL_INTERVAL_MS);
  const pollIntervalMs = Number.isFinite(parsedPoll)
    ? Math.max(500, Math.min(10_000, Math.round(parsedPoll)))
    : 2_500;

  const envEnabledDefault =
    String(process.env.ACESTEP_ENABLED || '').trim().toLowerCase() === 'true' || Boolean(rawUrl);

  if (!rawUrl) {
    return {
      baseUrl: '',
      endpointMasked: 'غير مهيأ (ACESTEP_API_BASE_URL غير مضبوط)',
      apiKeyConfigured: Boolean(rawKey),
      modelVersion,
      timeoutMs,
      pollIntervalMs,
      envEnabledDefault,
      configured: false,
      validationError: 'متغير البيئة ACESTEP_API_BASE_URL غير مضبوط على الخادم.',
    };
  }

  const validated = validateAceStepBaseUrl(rawUrl);
  if (!validated.ok) {
    return {
      baseUrl: '',
      endpointMasked: 'رابط غير صالح',
      apiKeyConfigured: Boolean(rawKey),
      modelVersion,
      timeoutMs,
      pollIntervalMs,
      envEnabledDefault: false,
      configured: false,
      validationError: validated.reason,
    };
  }

  return {
    baseUrl: validated.normalizedUrl,
    endpointMasked: validated.maskedUrl,
    apiKeyConfigured: Boolean(rawKey),
    modelVersion,
    timeoutMs,
    pollIntervalMs,
    envEnabledDefault,
    configured: true,
  };
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...extra,
  };
  const apiKey = (process.env.ACESTEP_API_KEY || '').trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AceStepProviderError('CANCELLED', 'تم إلغاء طلب التوليد بناءً على طلب المستخدم.'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new AceStepProviderError('CANCELLED', 'تم إلغاء طلب التوليد بناءً على طلب المستخدم.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function extractGpuMetrics(payload: unknown): ProviderGpuMetrics | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const obj = payload as Record<string, unknown>;
  const data = (obj.data && typeof obj.data === 'object' ? obj.data : obj) as Record<string, unknown>;

  const gpuObj =
    (data.gpu && typeof data.gpu === 'object' ? (data.gpu as Record<string, unknown>) : null) ||
    (data.device && typeof data.device === 'object' ? (data.device as Record<string, unknown>) : null);

  if (gpuObj) {
    return {
      available: true,
      deviceName: typeof gpuObj.name === 'string' ? gpuObj.name : typeof gpuObj.device === 'string' ? gpuObj.device : undefined,
      vramUsedMb: typeof gpuObj.vram_used_mb === 'number' ? gpuObj.vram_used_mb : undefined,
      vramTotalMb: typeof gpuObj.vram_total_mb === 'number' ? gpuObj.vram_total_mb : undefined,
      utilizationPercent: typeof gpuObj.utilization === 'number' ? gpuObj.utilization : undefined,
      rawInfo: gpuObj,
    };
  }

  if (typeof data.device === 'string' || typeof data.gpu_name === 'string') {
    return {
      available: true,
      deviceName: String(data.gpu_name || data.device),
      vramUsedMb: typeof data.vram_used_mb === 'number' ? data.vram_used_mb : undefined,
      vramTotalMb: typeof data.vram_total_mb === 'number' ? data.vram_total_mb : undefined,
    };
  }

  return undefined;
}

export interface AceStepTaskExecutionCallbacks {
  onSubmitted?: (taskId: string) => void;
  onProcessing?: (progressPercent?: number) => void;
}

export interface AceStepTaskAudioOutput {
  taskId: string;
  seed: number;
  buffer: Buffer;
  detectedFormat: 'mp3' | 'wav' | 'flac' | 'ogg';
  mimeType: 'audio/mpeg' | 'audio/wav';
  extension: 'mp3' | 'wav';
  durationSec: number;
  remoteFilePath: string;
  elapsedMs: number;
}

export class AceStepProvider {
  readonly providerId = 'ace_step_1_5' as const;
  readonly displayName = 'ACE-Step 1.5';
  readonly displayNameAr = 'محرك ACE-Step 1.5 (غناء وموسيقى عربية)';

  getConfig(): AceStepEnvConfig {
    return getAceStepEnvConfig();
  }

  /**
   * Executes a live read-only health check against the configured ACE-Step 1.5 FastAPI server:
   *   1. GET /health
   *   2. GET /v1/models (best-effort)
   */
  async pingHealth(): Promise<{
    connected: boolean;
    latencyMs?: number;
    loadedModels?: string[];
    gpuMetrics?: ProviderGpuMetrics;
    errorDetail?: string;
  }> {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      return {
        connected: false,
        errorDetail: cfg.validationError || 'لم يتم ضبط عنوان خادم ACE-Step 1.5 (ACESTEP_API_BASE_URL).',
      };
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6_000);

    try {
      const healthResp = await fetch(`${cfg.baseUrl}/health`, {
        method: 'GET',
        headers: buildAuthHeaders(),
        signal: controller.signal,
      });

      const latencyMs = Date.now() - startedAt;

      if (!healthResp.ok) {
        return {
          connected: false,
          latencyMs,
          errorDetail: `أعاد خادم ACE-Step 1.5 حالة HTTP ${healthResp.status} على نقطة /health.`,
        };
      }

      let healthJson: unknown = null;
      try {
        healthJson = await healthResp.json();
      } catch {
        // Some proxies return plain text "ok"
      }

      const gpuMetrics = extractGpuMetrics(healthJson);

      // Best-effort query of GET /v1/models
      let loadedModels: string[] | undefined;
      try {
        const modelsResp = await fetch(`${cfg.baseUrl}/v1/models`, {
          method: 'GET',
          headers: buildAuthHeaders(),
          signal: controller.signal,
        });
        if (modelsResp.ok) {
          const modelsJson = (await modelsResp.json()) as Record<string, unknown>;
          const rawList =
            (Array.isArray((modelsJson.data as Record<string, unknown>)?.models)
              ? ((modelsJson.data as Record<string, unknown>).models as unknown[])
              : Array.isArray(modelsJson.models)
              ? (modelsJson.models as unknown[])
              : Array.isArray(modelsJson.data)
              ? (modelsJson.data as unknown[])
              : []) || [];

          loadedModels = rawList
            .map((item) => {
              if (typeof item === 'string') return item;
              if (item && typeof item === 'object') {
                const rec = item as Record<string, unknown>;
                return String(rec.name || rec.id || rec.model || '');
              }
              return '';
            })
            .filter(Boolean);
        }
      } catch {
        // Optional endpoint; health already passed
      }

      return {
        connected: true,
        latencyMs,
        loadedModels,
        gpuMetrics,
      };
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        connected: false,
        latencyMs: Date.now() - startedAt,
        errorDetail: isAbort
          ? 'انتهت مهلة الاتصال بخادم ACE-Step 1.5 (6 ثوانٍ) دون استجابة.'
          : `تعذر الاتصال بخادم ACE-Step 1.5: ${err instanceof Error ? err.message : 'خطأ شبكة'}`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Submits ONE independent real generation task to ACE-Step 1.5 Official FastAPI:
   *   1. POST /release_task
   *   2. Poll POST /query_result with { task_id_list: [taskId] }
   *   3. Download binary audio via GET /v1/audio?path=<file>
   *   4. Strictly verify genuine audio binary header before returning
   *
   * NEVER falls back to another provider or synthetic audio.
   */
  async generateSingleTask(input: {
    prompt: AceStepEngineeredPrompt;
    seed: number;
    signal?: AbortSignal;
    callbacks?: AceStepTaskExecutionCallbacks;
  }): Promise<AceStepTaskAudioOutput> {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      throw new AceStepProviderError(
        'ACESTEP_NOT_CONFIGURED',
        'محرك ACE-Step 1.5 غير متصل حالياً: لم يتم ضبط عنوان الخادم (ACESTEP_API_BASE_URL) في إعدادات الخادم.'
      );
    }

    const startedAt = Date.now();
    const deadlineAt = startedAt + cfg.timeoutMs;

    // Step 1: POST /release_task with strictly official ACE-Step 1.5 parameters
    const requestBody: Record<string, unknown> = {
      prompt: input.prompt.captionEn,
      lyrics: input.prompt.formattedLyricsAr,
      vocal_language: input.prompt.vocalLanguage,
      bpm: input.prompt.bpm,
      key_scale: input.prompt.keyscale,
      time_signature: input.prompt.timeSignature,
      audio_duration: input.prompt.audioDurationSec,
      audio_format: input.prompt.audioFormat,
      batch_size: 1,
      use_random_seed: false,
      seed: input.seed,
      thinking: true,
      model: cfg.modelVersion,
    };

    const submitController = new AbortController();
    const onOuterAbort = () => submitController.abort();
    input.signal?.addEventListener('abort', onOuterAbort, { once: true });
    const submitTimer = setTimeout(() => submitController.abort(), 30_000);

    let taskId = '';
    try {
      const releaseResp = await fetch(`${cfg.baseUrl}/release_task`, {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(requestBody),
        signal: submitController.signal,
      });

      if (!releaseResp.ok) {
        const errText = (await releaseResp.text().catch(() => '')).slice(0, 300);
        throw new AceStepProviderError(
          'ACESTEP_SUBMIT_FAILED',
          `رفض خادم ACE-Step 1.5 طلب التوليد (HTTP ${releaseResp.status})${errText ? `: ${errText}` : ''}`,
          { httpStatus: releaseResp.status }
        );
      }

      const releaseJson = (await releaseResp.json()) as Record<string, unknown>;
      const dataObj =
        releaseJson.data && typeof releaseJson.data === 'object'
          ? (releaseJson.data as Record<string, unknown>)
          : releaseJson;

      if (typeof dataObj.task_id === 'string' && dataObj.task_id.trim()) {
        taskId = dataObj.task_id.trim();
      } else if (Array.isArray(dataObj.task_id_list) && typeof dataObj.task_id_list[0] === 'string') {
        taskId = dataObj.task_id_list[0].trim();
      }

      if (!taskId) {
        throw new AceStepProviderError(
          'ACESTEP_INVALID_SUBMIT_RESPONSE',
          'لم يُعد خادم ACE-Step 1.5 معرّف مهمة (task_id) صالحاً بعد استدعاء /release_task.'
        );
      }
    } catch (err) {
      if (err instanceof AceStepProviderError) throw err;
      if (input.signal?.aborted) {
        throw new AceStepProviderError('CANCELLED', 'تم إلغاء التوليد قبل بدء المعالجة.');
      }
      throw new AceStepProviderError(
        'ACESTEP_CONNECTION_ERROR',
        `تعذر إرسال الطلب إلى خادم ACE-Step 1.5: ${err instanceof Error ? err.message : 'خطأ اتصال'}`
      );
    } finally {
      clearTimeout(submitTimer);
      input.signal?.removeEventListener('abort', onOuterAbort);
    }

    input.callbacks?.onSubmitted?.(taskId);

    // Step 2: Poll POST /query_result until status === 1 (Succeeded) or 2 (Failed) or timeout/cancel
    let remoteFilePath = '';
    while (Date.now() < deadlineAt) {
      if (input.signal?.aborted) {
        throw new AceStepProviderError('CANCELLED', 'تم إلغاء مهمة التوليد أثناء المعالجة.');
      }

      const pollController = new AbortController();
      const onPollAbort = () => pollController.abort();
      input.signal?.addEventListener('abort', onPollAbort, { once: true });
      const pollTimer = setTimeout(() => pollController.abort(), 15_000);

      try {
        const pollResp = await fetch(`${cfg.baseUrl}/query_result`, {
          method: 'POST',
          headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ task_id_list: [taskId] }),
          signal: pollController.signal,
        });

        if (!pollResp.ok) {
          throw new AceStepProviderError(
            'ACESTEP_POLL_HTTP_ERROR',
            `فشل الاستعلام عن حالة المهمة في ACE-Step 1.5 (HTTP ${pollResp.status}).`,
            { httpStatus: pollResp.status }
          );
        }

        const pollJson = (await pollResp.json()) as Record<string, unknown>;
        const items = Array.isArray(pollJson.data)
          ? (pollJson.data as Array<Record<string, unknown>>)
          : Array.isArray(pollJson.results)
          ? (pollJson.results as Array<Record<string, unknown>>)
          : [];

        const entry =
          items.find((it) => it && String(it.task_id || '') === taskId) || items[0];

        if (entry) {
          const statusVal = Number(entry.status);
          // Only report real provider progress if numeric progress is explicitly returned by server
          const realProgress =
            typeof entry.progress === 'number' && Number.isFinite(entry.progress)
              ? Math.max(0, Math.min(100, Math.round(entry.progress)))
              : undefined;

          if (statusVal === 0 || entry.status === 'queued' || entry.status === 'running') {
            input.callbacks?.onProcessing?.(realProgress);
          } else if (statusVal === 2 || entry.status === 'failed') {
            const errMsg =
              typeof entry.error === 'string' && entry.error.trim()
                ? entry.error.trim()
                : typeof entry.message === 'string' && entry.message.trim()
                ? entry.message.trim()
                : 'أبلغ خادم ACE-Step 1.5 عن فشل توليد الصوت.';
            throw new AceStepProviderError('ACESTEP_GENERATION_FAILED', errMsg);
          } else if (statusVal === 1 || entry.status === 'succeeded' || entry.status === 'completed') {
            remoteFilePath = this.extractAudioPathFromQueryEntry(entry);
            if (!remoteFilePath) {
              throw new AceStepProviderError(
                'ACESTEP_NO_AUDIO_IN_RESULT',
                'أكمل خادم ACE-Step 1.5 المهمة لكنه لم يُعد مسار ملف صوتي صالح.'
              );
            }
            break;
          }
        }
      } catch (err) {
        if (err instanceof AceStepProviderError) throw err;
        if (input.signal?.aborted) {
          throw new AceStepProviderError('CANCELLED', 'تم إلغاء المهمة بناءً على طلب المستخدم.');
        }
        throw new AceStepProviderError(
          'ACESTEP_POLL_NETWORK_ERROR',
          `انقطع الاتصال بخادم ACE-Step 1.5 أثناء متابعة المهمة: ${
            err instanceof Error ? err.message : 'خطأ شبكة'
          }`
        );
      } finally {
        clearTimeout(pollTimer);
        input.signal?.removeEventListener('abort', onPollAbort);
      }

      await sleepWithAbort(cfg.pollIntervalMs, input.signal);
    }

    if (!remoteFilePath) {
      throw new AceStepProviderError(
        'ACESTEP_TIMEOUT',
        `انتهت مهلة انتظار خادم ACE-Step 1.5 (${Math.round(cfg.timeoutMs / 1000)} ثانية) قبل استلام الملف الصوتي.`
      );
    }

    // Step 3: Download genuine audio binary from GET /v1/audio?path=... (or relative URL on SAME base origin)
    const audioDownloadUrl = this.buildSafeAudioDownloadUrl(cfg.baseUrl, remoteFilePath);
    const dlController = new AbortController();
    const onDlAbort = () => dlController.abort();
    input.signal?.addEventListener('abort', onDlAbort, { once: true });
    const dlTimer = setTimeout(() => dlController.abort(), 45_000);

    try {
      const dlResp = await fetch(audioDownloadUrl, {
        method: 'GET',
        headers: buildAuthHeaders({ Accept: 'audio/*, application/octet-stream' }),
        signal: dlController.signal,
      });

      if (!dlResp.ok) {
        throw new AceStepProviderError(
          'ACESTEP_AUDIO_DOWNLOAD_FAILED',
          `تعذر تحميل الملف الصوتي الناتج من خادم ACE-Step 1.5 (HTTP ${dlResp.status}).`,
          { httpStatus: dlResp.status }
        );
      }

      const arrayBuf = await dlResp.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);

      // Step 4: Strict binary audio verification (never accept empty/text/broken responses)
      const verified = verifyRealAudioBuffer(buffer, input.prompt.audioFormat);
      if (!verified.valid || verified.detectedFormat === 'unknown') {
        throw new AceStepProviderError(
          'ACESTEP_INVALID_AUDIO_BINARY',
          verified.reason || 'الملف المستلم من ACE-Step 1.5 لم يجتز التحقق من صحة الصوت الثنائي.'
        );
      }

      return {
        taskId,
        seed: input.seed,
        buffer,
        detectedFormat: verified.detectedFormat,
        mimeType: verified.mimeType,
        extension: verified.extension,
        durationSec: input.prompt.audioDurationSec,
        remoteFilePath,
        elapsedMs: Date.now() - startedAt,
      };
    } catch (err) {
      if (err instanceof AceStepProviderError) throw err;
      if (input.signal?.aborted) {
        throw new AceStepProviderError('CANCELLED', 'تم إلغاء تنزيل الملف الصوتي.');
      }
      throw new AceStepProviderError(
        'ACESTEP_DOWNLOAD_NETWORK_ERROR',
        `فشل تحميل الملف الصوتي من خادم ACE-Step 1.5: ${err instanceof Error ? err.message : 'خطأ شبكة'}`
      );
    } finally {
      clearTimeout(dlTimer);
      input.signal?.removeEventListener('abort', onDlAbort);
    }
  }

  /**
   * Parses official ACE-Step 1.5 `/query_result` payload where `result` may be a JSON-encoded string
   * or an array of objects containing `{ file: "..." }` or `{ url: "..." }` or `{ audio_path: "..." }`.
   */
  private extractAudioPathFromQueryEntry(entry: Record<string, unknown>): string {
    let parsedResult: unknown = entry.result;
    if (typeof parsedResult === 'string' && parsedResult.trim()) {
      const rawStr = parsedResult.trim();
      try {
        parsedResult = JSON.parse(rawStr);
      } catch {
        // Might be a direct file path string
        if (rawStr.includes('/') || rawStr.endsWith('.mp3') || rawStr.endsWith('.wav')) {
          return rawStr;
        }
      }
    }

    const candidates: Array<Record<string, unknown>> = [];
    if (Array.isArray(parsedResult)) {
      for (const item of parsedResult) {
        if (item && typeof item === 'object') candidates.push(item as Record<string, unknown>);
      }
    } else if (parsedResult && typeof parsedResult === 'object') {
      candidates.push(parsedResult as Record<string, unknown>);
    }
    candidates.push(entry);

    for (const obj of candidates) {
      for (const key of ['file', 'audio_path', 'path', 'url', 'audio_url']) {
        const val = obj[key];
        if (typeof val === 'string' && val.trim().length > 0) {
          return val.trim();
        }
      }
    }

    return '';
  }

  /**
   * Ensures audio download requests stay strictly pinned to the configured ACE-Step server origin (SSRF-safe).
   */
  private buildSafeAudioDownloadUrl(baseUrl: string, remotePathOrUrl: string): string {
    const baseOrigin = new URL(baseUrl).origin;

    if (remotePathOrUrl.startsWith('http://') || remotePathOrUrl.startsWith('https://')) {
      const target = new URL(remotePathOrUrl);
      if (target.origin !== baseOrigin) {
        throw new AceStepProviderError(
          'ACESTEP_SSRF_BLOCKED',
          'تم رفض تحميل رابط صوتي خارج نطاق خادم ACE-Step 1.5 المعتمد.'
        );
      }
      return target.toString();
    }

    if (remotePathOrUrl.startsWith('/v1/audio')) {
      return `${baseUrl}${remotePathOrUrl}`;
    }

    return `${baseUrl}/v1/audio?path=${encodeURIComponent(remotePathOrUrl)}`;
  }
}

export const aceStepProvider = new AceStepProvider();
