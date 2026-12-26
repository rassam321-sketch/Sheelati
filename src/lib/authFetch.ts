import { auth } from './firebase';

/**
 * Authenticated fetch wrapper for SHEELATI AI backend endpoints.
 * Cryptographically authenticates every protected request using the signed-in
 * user's Firebase ID Token (`Authorization: Bearer <token>`).
 *
 * NEVER sends spoofable identity headers (x-user-email, x-user-id, x-sheelati-admin-email, etc.).
 */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      if (idToken) {
        headers.set('Authorization', `Bearer ${idToken}`);
      }
    } catch {
      // If token retrieval fails, let the server respond with 401 cleanly
    }
  }
  return fetch(input, {
    credentials: init.credentials ?? 'same-origin',
    ...init,
    headers,
  });
}

export class NonJsonApiResponseError extends Error {
  readonly status: number;
  readonly isHtmlProxyResponse: boolean;

  constructor(status: number, isHtmlProxyResponse: boolean, message: string) {
    super(message);
    this.name = 'NonJsonApiResponseError';
    this.status = status;
    this.isHtmlProxyResponse = isHtmlProxyResponse;
  }
}

/**
 * Safely parses JSON from API responses so reverse-proxy HTML pages (502/504/302)
 * never bubble raw "Unexpected token '<'" syntax errors to the user interface.
 */
export async function parseApiJsonResponse<T = Record<string, unknown>>(
  resp: Response
): Promise<T> {
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  const rawText = await resp.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (resp.ok) return {} as T;
    throw new NonJsonApiResponseError(
      resp.status,
      false,
      `استجاب الخادم برمز (${resp.status}) بدون بيانات. يرجى إعادة المحاولة.`
    );
  }

  const looksLikeHtml =
    trimmed.startsWith('<') ||
    contentType.includes('text/html') ||
    trimmed.toLowerCase().includes('<html');

  if (looksLikeHtml) {
    throw new NonJsonApiResponseError(
      resp.status,
      true,
      resp.status === 504 || resp.status === 408
        ? 'استغرق الاتصال بالخادم وقتاً أطول من المعتاد. يرجى إعادة المحاولة الآن.'
        : 'انتهت جلسة الاتصال المؤقتة بالخادم أو أُعيد تشغيله. يرجى المحاولة مجدداً أو تحديث الصفحة.'
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new NonJsonApiResponseError(
      resp.status,
      false,
      'استجابة الخادم غير صالحة مؤقتاً. يرجى المحاولة مجدداً.'
    );
  }
}
