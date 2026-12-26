import crypto from 'crypto';
import {
  createPersistentMapStore,
  createPersistentSingletonStore,
} from '../services/persistentStore';
import {
  PaymentGatewayId,
  PaymentProvider,
  PaymentSession,
  PaymentWebhookPayload,
  PaymentWebhookResult,
} from './types';

export const DEFAULT_MERCHANT_REF = process.env.PAYMENT_MERCHANT_REF || 'SHL-MERCHANT-SA';

const runtimeSecretsStore = createPersistentSingletonStore<{
  webhookSecret: string;
}>('payment_runtime_secret', {
  webhookSecret: crypto.randomBytes(32).toString('hex'),
});

function getWebhookSecret(): string {
  if (process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.length >= 16) {
    return process.env.PAYMENT_WEBHOOK_SECRET;
  }
  return runtimeSecretsStore.get().webhookSecret;
}

interface ProcessedWebhookRecord {
  webhookId: string;
  sessionId: string;
  orderId: string;
  event: string;
  processedAt: string;
}

const paymentSessions = createPersistentMapStore<PaymentSession>('payment_sessions');
const processedWebhooks = createPersistentMapStore<ProcessedWebhookRecord>('processed_webhooks');

/**
 * Canonical HMAC-SHA256 webhook signature covering every security-sensitive payment field:
 * webhookId, sessionId, event, amountSar (fixed 2 decimals), currency, orderId, merchantRef.
 */
export function signDemoWebhook(input: {
  webhookId: string;
  sessionId: string;
  orderId: string;
  merchantRef: string;
  amountSar: number;
  currency: string;
  event: string;
}): string {
  const canonicalAmount = Number(input.amountSar).toFixed(2);
  const canonicalPayload = [
    input.webhookId,
    input.sessionId,
    input.event,
    canonicalAmount,
    String(input.currency || '').toUpperCase(),
    input.orderId,
    input.merchantRef,
  ].join(':');

  return crypto
    .createHmac('sha256', getWebhookSecret())
    .update(canonicalPayload)
    .digest('hex');
}

export interface SimulatedProviderVerificationResult {
  verified: boolean;
  statusCode: number;
  code:
    | 'VERIFIED_PAID'
    | 'TRANSACTION_NOT_FOUND'
    | 'OWNER_MISMATCH'
    | 'ORDER_ID_MISMATCH'
    | 'MERCHANT_REF_MISMATCH'
    | 'CURRENCY_INVALID'
    | 'AMOUNT_INVALID'
    | 'PAYMENT_NOT_PAID';
  session?: PaymentSession;
  error?: string;
}

export class DemoPaymentProvider implements PaymentProvider {
  readonly mode = 'demo' as const;

  initiatePayment(input: {
    orderId: string;
    userId: string;
    projectId: string;
    previewId: string;
    previewVariant: 'A' | 'B' | 'C';
    gateway: PaymentGatewayId;
    subtotalSar: number;
    vatRate: number;
    discountSar: number;
    audioMeta: PaymentSession['audioMeta'];
  }): PaymentSession {
    const sessionId = `pay_demo_${crypto.randomBytes(8).toString('hex')}`;
    const discounted = Math.max(0, Number((input.subtotalSar - input.discountSar).toFixed(2)));
    const vatAmountSar = Number((discounted * input.vatRate).toFixed(2));
    const totalSar = Number((discounted + vatAmountSar).toFixed(2));
    const now = new Date().toISOString();
    const invoiceNumber = `SHL-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const transactionId = `DEMO-TXN-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

    const session: PaymentSession = {
      sessionId,
      orderId: input.orderId,
      userId: input.userId,
      projectId: input.projectId,
      previewId: input.previewId,
      previewVariant: input.previewVariant,
      gateway: input.gateway,
      mode: 'demo',
      merchantRef: DEFAULT_MERCHANT_REF,
      subtotalSar: input.subtotalSar,
      vatRate: input.vatRate,
      vatAmountSar,
      discountSar: input.discountSar,
      totalSar,
      currency: 'SAR',
      status: 'pending',
      transactionId,
      invoiceNumber,
      audioMeta: input.audioMeta,
      createdAt: now,
      updatedAt: now,
    };

    paymentSessions.set(sessionId, session);
    return session;
  }

  verifyPayment(sessionId: string, userId: string): PaymentSession | null {
    const session = paymentSessions.get(sessionId);
    if (!session || session.userId !== userId) return null;
    return session;
  }

  getByOrderId(orderId: string, userId: string): PaymentSession | null {
    for (const session of paymentSessions.values()) {
      if (session.orderId === orderId && session.userId === userId) {
        return session;
      }
    }
    return null;
  }

  /**
   * Authoritative server-side payment verification for master downloads.
   * Never trusts client-supplied fallback metadata or browser redirects.
   */
  verifyWithSimulatedProvider(input: {
    sessionId?: string;
    orderId?: string;
    userId: string;
    expectedOrderId?: string;
  }): SimulatedProviderVerificationResult {
    let session: PaymentSession | undefined;

    if (input.sessionId) {
      session = paymentSessions.get(input.sessionId);
    }
    if (!session && input.orderId) {
      for (const candidate of paymentSessions.values()) {
        if (candidate.orderId === input.orderId) {
          session = candidate;
          break;
        }
      }
    }

    if (!session) {
      return {
        verified: false,
        statusCode: 402,
        code: 'TRANSACTION_NOT_FOUND',
        error: 'لم يتم العثور على سجل معاملة دفع موثق على الخادم لهذا الطلب.',
      };
    }

    if (session.userId !== input.userId) {
      return {
        verified: false,
        statusCode: 403,
        code: 'OWNER_MISMATCH',
        error: 'غير مصرح بالتحقق من معاملة دفع مملوكة لمستخدم آخر.',
      };
    }

    if (input.expectedOrderId && session.orderId !== input.expectedOrderId) {
      return {
        verified: false,
        statusCode: 400,
        code: 'ORDER_ID_MISMATCH',
        error: 'رقم الطلب لا يطابق معاملة الدفع المسجلة على الخادم.',
      };
    }

    if (session.merchantRef !== DEFAULT_MERCHANT_REF) {
      return {
        verified: false,
        statusCode: 400,
        code: 'MERCHANT_REF_MISMATCH',
        error: 'معرّف التاجر للمعاملة غير مطابق.',
      };
    }

    if (session.currency !== 'SAR') {
      return {
        verified: false,
        statusCode: 400,
        code: 'CURRENCY_INVALID',
        error: 'عملة المعاملة غير صالحة (المطلوب SAR).',
      };
    }

    if (!Number.isFinite(session.totalSar) || session.totalSar < 0) {
      return {
        verified: false,
        statusCode: 400,
        code: 'AMOUNT_INVALID',
        error: 'مبلغ المعاملة غير صالح.',
      };
    }

    if (session.status !== 'paid') {
      return {
        verified: false,
        statusCode: 402,
        code: 'PAYMENT_NOT_PAID',
        session,
        error: `لم يتم تأكيد سداد الطلب بعد (الحالة الحالية: ${session.status}). لا يمكن فتح التحميل قبل التحقق من الدفع.`,
      };
    }

    return {
      verified: true,
      statusCode: 200,
      code: 'VERIFIED_PAID',
      session,
    };
  }

  /**
   * Strict Webhook Handler:
   * 1. Requires webhookId, sessionId, orderId, merchantRef, amountSar, currency, event, signature.
   * 2. Rejects duplicate/replayed webhookIds with 409 Conflict.
   * 3. Verifies HMAC-SHA256 signature with constant-time comparison (401 on invalid).
   * 4. Verifies session existence, orderId, merchantRef, currency === 'SAR', and exact amountSar (400 on mismatch).
   * 5. Persists updated transaction status & processed webhook ID atomically.
   */
  handleWebhook(payload: PaymentWebhookPayload): PaymentWebhookResult {
    const webhookId = String(payload.webhookId || '').trim();
    const sessionId = String(payload.sessionId || '').trim();
    const orderId = String(payload.orderId || '').trim();
    const merchantRef = String(payload.merchantRef || '').trim();
    const currency = String(payload.currency || '').trim().toUpperCase();
    const amountSar = Number(payload.amountSar);
    const event = payload.event;
    const signature = String(payload.signature || '').trim();

    if (
      !webhookId ||
      !sessionId ||
      !orderId ||
      !merchantRef ||
      !currency ||
      !Number.isFinite(amountSar) ||
      !['payment.paid', 'payment.failed', 'payment.refunded', 'payment.pending'].includes(event)
    ) {
      return {
        ok: false,
        statusCode: 400,
        code: 'MALFORMED_WEBHOOK_PAYLOAD',
        error: 'حقول إشعار الدفع (Webhook) غير مكتملة أو غير صالحة.',
      };
    }

    // 1. Verify HMAC signature BEFORE mutating state
    const expected = signDemoWebhook({
      webhookId,
      sessionId,
      orderId,
      merchantRef,
      amountSar,
      currency,
      event,
    });
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return {
        ok: false,
        statusCode: 401,
        code: 'INVALID_WEBHOOK_SIGNATURE',
        error: 'توقيع إشعار الدفع غير صالح (Invalid HMAC signature).',
      };
    }

    // 2. Anti-replay: reject duplicate webhookId
    if (processedWebhooks.has(webhookId)) {
      return {
        ok: false,
        statusCode: 409,
        code: 'DUPLICATE_WEBHOOK',
        error: 'تمت معالجة إشعار الدفع هذا مسبقاً (Duplicate / Replay Webhook Rejected).',
      };
    }

    // 3. Validate persistent transaction record
    const session = paymentSessions.get(sessionId);
    if (!session) {
      return {
        ok: false,
        statusCode: 404,
        code: 'SESSION_NOT_FOUND',
        error: 'معاملة الدفع غير موجودة على الخادم.',
      };
    }

    if (session.orderId !== orderId) {
      return {
        ok: false,
        statusCode: 400,
        code: 'ORDER_ID_MISMATCH',
        error: 'رقم الطلب في إشعار الدفع لا يطابق المعاملة المسجلة.',
      };
    }

    if (session.merchantRef !== merchantRef || merchantRef !== DEFAULT_MERCHANT_REF) {
      return {
        ok: false,
        statusCode: 400,
        code: 'MERCHANT_REF_MISMATCH',
        error: 'معرّف التاجر في إشعار الدفع غير مطابق.',
      };
    }

    if (currency !== 'SAR' || currency !== session.currency) {
      return {
        ok: false,
        statusCode: 400,
        code: 'CURRENCY_MISMATCH',
        error: `العملة غير مطابقة (المتوقع: SAR، المستلم: ${currency}).`,
      };
    }

    if (Math.abs(amountSar - session.totalSar) >= 0.01) {
      return {
        ok: false,
        statusCode: 400,
        code: 'AMOUNT_MISMATCH',
        error: `المبلغ غير مطابق (المتوقع: ${session.totalSar.toFixed(2)} SAR، المستلم: ${amountSar.toFixed(2)} SAR).`,
      };
    }

    const now = new Date().toISOString();
    if (event === 'payment.paid') {
      session.status = 'paid';
      session.verifiedAt = now;
    } else if (event === 'payment.failed') {
      session.status = 'failed';
    } else if (event === 'payment.refunded') {
      session.status = 'refunded';
    } else {
      session.status = 'pending';
    }

    session.lastWebhookId = webhookId;
    session.updatedAt = now;
    paymentSessions.set(session.sessionId, session);
    processedWebhooks.set(webhookId, {
      webhookId,
      sessionId: session.sessionId,
      orderId: session.orderId,
      event,
      processedAt: now,
    });

    return { ok: true, statusCode: 200, code: 'WEBHOOK_PROCESSED', session };
  }

  refundPayment(sessionId: string): PaymentSession | null {
    const session = paymentSessions.get(sessionId);
    if (!session) return null;
    session.status = 'refunded';
    session.updatedAt = new Date().toISOString();
    paymentSessions.set(session.sessionId, session);
    return session;
  }
}

export const paymentProvider = new DemoPaymentProvider();
