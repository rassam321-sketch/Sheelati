import { GoogleGenAI } from '@google/genai';

export const DEFAULT_GEMINI_TEXT_MODEL = 'gemini-helium';
export const FALLBACK_GEMINI_TEXT_MODEL = 'gemini-3.5-flash-lite';

export const TEXT_MODEL_CANDIDATES = [
  DEFAULT_GEMINI_TEXT_MODEL,
  FALLBACK_GEMINI_TEXT_MODEL,
] as const;

export class GeminiTextApiError extends Error {
  readonly code: 'GEMINI_API_KEY_MISSING' | 'QUOTA_EXCEEDED' | 'PERMISSION_DENIED' | 'UPSTREAM_ERROR';
  readonly httpStatus: number;

  constructor(
    code: 'GEMINI_API_KEY_MISSING' | 'QUOTA_EXCEEDED' | 'PERMISSION_DENIED' | 'UPSTREAM_ERROR',
    message: string,
    httpStatus = 502
  ) {
    super(message);
    this.name = 'GeminiTextApiError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

let cachedTextAi: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

// Per-model rate-limit cooldown so we stop hammering an exhausted free-tier model
const modelCooldownUntil = new Map<string, number>();

export function isGeminiTextConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function getSharedGeminiTextClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedTextAi || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedTextAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTextAi;
}

function classifyUpstreamError(err: unknown): {
  isQuota: boolean;
  isTransient: boolean;
  isAuthError: boolean;
  retryAfterMs: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  const status = (err as { status?: number; code?: number })?.status ?? (err as { code?: number })?.code;

  const isQuota =
    status === 429 ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate-limit');

  const isTransient =
    status === 503 ||
    status === 500 ||
    status === 504 ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('timeout');

  const isAuthError =
    status === 403 ||
    status === 401 ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid');

  // Parse retryDelay like "49299s" or "60s", capped at 15 minutes in-process
  let retryAfterMs = isQuota ? 5 * 60_000 : 30_000;
  const delayMatch = raw.match(/retryDelay["']?\s*[:=]\s*["']?(\d+)s/i);
  if (delayMatch) {
    const parsedSec = Number(delayMatch[1]);
    if (Number.isFinite(parsedSec) && parsedSec > 0) {
      retryAfterMs = Math.min(parsedSec * 1000, 15 * 60_000);
    }
  }

  return { isQuota, isTransient, isAuthError, retryAfterMs, message: raw };
}

export interface StructuredJsonInteractionOptions {
  prompt: string;
  systemInstruction?: string;
  schema: Record<string, unknown>;
  timeoutMs?: number;
  thinkingLevel?: 'minimal' | 'low' | 'medium';
}

/**
 * Runs a stateless JSON interaction via `@google/genai` Interactions API (`ai.interactions.create`)
 * using `gemini-helium` as the primary model and automatically falling back to `gemini-3.5-flash-lite`
 * on 429/503 quota or temporary demand spikes.
 */
export async function createStructuredJsonInteraction<T = Record<string, unknown>>(
  options: StructuredJsonInteractionOptions
): Promise<{ data: T; model: string }> {
  const ai = getSharedGeminiTextClient();
  if (!ai) {
    throw new GeminiTextApiError(
      'GEMINI_API_KEY_MISSING',
      'خدمة Gemini AI غير مفعلة حالياً (مفتاح GEMINI_API_KEY غير مهيأ على الخادم).',
      503
    );
  }

  const now = Date.now();
  const availableModels = TEXT_MODEL_CANDIDATES.filter(
    (m) => (modelCooldownUntil.get(m) ?? 0) <= now
  );
  const modelsToTry = availableModels.length > 0 ? availableModels : [FALLBACK_GEMINI_TEXT_MODEL];

  let lastQuota = false;
  let lastAuth = false;
  let lastErrorMessage = 'Gemini upstream error';

  for (const model of modelsToTry) {
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    try {
      const interactionPromise = ai.interactions.create({
        model,
        input: options.prompt,
        ...(options.systemInstruction ? { system_instruction: options.systemInstruction } : {}),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: options.schema,
        },
        ...(model === 'gemini-helium' && options.thinkingLevel
          ? { generation_config: { thinking_level: options.thinkingLevel } }
          : {}),
        store: false,
        stream: false,
      });
      const interaction = options.timeoutMs
        ? await Promise.race([
            interactionPromise,
            new Promise<never>((_, reject) => {
              timeoutHandle = setTimeout(() => reject(new Error('GEMINI_REQUEST_TIMEOUT')), options.timeoutMs);
            }),
          ])
        : await interactionPromise;

      const text = (interaction.output_text ?? '{}').trim();
      const parsed = JSON.parse(text || '{}') as T;
      return { data: parsed, model };
    } catch (err) {
      const classified = classifyUpstreamError(err);
      lastErrorMessage = classified.message;

      if (classified.isAuthError) {
        lastAuth = true;
        break;
      }

      if (classified.isQuota) {
        lastQuota = true;
        modelCooldownUntil.set(model, Date.now() + classified.retryAfterMs);
        continue;
      }

      if (classified.isTransient) {
        modelCooldownUntil.set(model, Date.now() + 20_000);
        continue;
      }

      // Unexpected parse/schema error: try next candidate if available
      continue;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }

  if (lastAuth) {
    throw new GeminiTextApiError(
      'PERMISSION_DENIED',
      'تعذر التحقق من صلاحية مفتاح Gemini API. يرجى التحقق من المفتاح في لوحة Settings > Secrets.',
      403
    );
  }

  if (lastQuota) {
    throw new GeminiTextApiError(
      'QUOTA_EXCEEDED',
      'تم استهلاك الحد اليومي المجاني لطلبات Gemini AI مؤقتاً. يمكنك الترقية إلى مفتاح API مفعّل للفوترة عبر لوحة Settings > Secrets لزيادة الحصة، أو المحاولة لاحقاً.',
      429
    );
  }

  throw new GeminiTextApiError(
    'UPSTREAM_ERROR',
    `تعذر إتمام الطلب من Gemini AI حالياً (${lastErrorMessage.slice(0, 140)}).`,
    502
  );
}
