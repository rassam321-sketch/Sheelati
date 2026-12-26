import { lyriaProviderAdapter } from '../producer/LyriaProviderAdapter';
import { ProviderHealthSnapshot } from './types';

/**
 * SHEELATI AI MUSIC ENGINE — LyriaProvider Read-Through Wrapper
 *
 * Exposes the existing, untouched Google Lyria 4 engine inside the unified
 * SHEELATI AI MUSIC ENGINE registry without altering a single Lyria 4 setting,
 * prompt pipeline, or One-Time Test safety guard.
 */
export class LyriaProviderWrapper {
  readonly providerId = 'google_lyria_4' as const;
  readonly displayName = 'Google Lyria 4';
  readonly displayNameAr = 'محرك Google Lyria 4 (المحرك الحالي)';
  readonly officialDocsUrl = 'https://ai.google.dev/gemini-api/docs/music-generation';

  getCapabilitiesSnapshot() {
    return lyriaProviderAdapter.getProviderCapabilities('lyria-4');
  }

  getHealthSnapshot(): ProviderHealthSnapshot {
    const caps = lyriaProviderAdapter.getProviderCapabilities('lyria-4');
    const guard = lyriaProviderAdapter.getOneTimeTestState();

    const connected = Boolean(caps.geminiKeyConfigured && caps.paidGateEnabled);
    const status = connected
      ? 'connected'
      : caps.geminiKeyConfigured
      ? 'locked_paid_gate'
      : 'disconnected';

    const statusLabelAr = connected
      ? 'متصل وجاهز للتوليد الحي'
      : caps.geminiKeyConfigured
      ? `مهيأ ومقفل بأمان (حارس التجربة: ${guard.callsUsed}/${guard.maxCalls})`
      : 'غير مهيأ (مفتاح Gemini API غير مضبوط)';

    return {
      providerId: this.providerId,
      displayName: this.displayName,
      displayNameAr: this.displayNameAr,
      modelVersion: caps.activeModel,
      enabled: true,
      configured: caps.geminiKeyConfigured,
      connected,
      status,
      statusLabelAr,
      endpointMasked: 'https://generativelanguage.googleapis.com/v1beta/interactions',
      officialRepoUrl: this.officialDocsUrl,
      license: 'Google Gemini API Commercial Terms',
      loadedModels: [caps.activeModel, caps.fallbackModel],
      estimatedOperatingCostNoteAr:
        'حوالي $0.06 لكل استدعاء توليد حي عبر Gemini API (مع حارس التجربة الواحدة).',
      remediationAr: connected
        ? undefined
        : 'المحرك الحالي Google Lyria 4 يعمل بإعداداته الحالية دون أي تغيير؛ لتفعيل التوليد الحي المدفوع يتطلب مفتاح Gemini API مدفوع وتفعيل LYRIA_4_PAID_ENABLED=true.',
      checkedAt: new Date().toISOString(),
    };
  }
}

export const lyriaProvider = new LyriaProviderWrapper();
