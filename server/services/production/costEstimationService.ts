import { getProviderAdapter, resolveConfiguredTrueSingingAdapter } from '../../providers/adapters/providerRegistry';
import { StudioEditOperation } from '../../providers/adapters/types';

const USD_TO_SAR = 3.75;

export interface CostEstimateResult {
  providerId: string;
  providerName: string;
  isTrueSingingProvider: boolean;
  isConfiguredOnServer: boolean;
  requiresPaidApproval: boolean;
  conceptCount: number;
  durationSec: number;
  unitCostUsd: number;
  totalEstimatedUsd: number;
  totalEstimatedSar: number;
  breakdownAr: string;
  pricingDisclaimerAr: string;
}

/**
 * 9. CostEstimationService
 * Provides transparent pre-generation and pre-edit cost estimates in USD & SAR before any
 * job is dispatched, clearly distinguishing paid Full Song providers from preview engines.
 */
export class CostEstimationService {
  estimateGeneration(input: {
    providerId?: string;
    conceptCount?: number;
    durationSec?: number;
    requireTrueSinging?: boolean;
  }): CostEstimateResult {
    const count = Math.max(1, Math.min(3, Math.round(input.conceptCount ?? 3)));
    const durationSec = Math.max(30, Math.min(300, Math.round(input.durationSec ?? 120)));

    const preferredId = input.providerId || 'google_lyria_4';
    const adapter =
      getProviderAdapter(preferredId) ||
      resolveConfiguredTrueSingingAdapter() ||
      getProviderAdapter('google_lyria_4')!;
    const caps = adapter.getCapabilities();

    let unitCostUsd = caps.estimatedCostPerFullTrackUsd;
    if (adapter.id === 'google_lyria_4') {
      unitCostUsd = 0.1; // Flat ~$0.10 per Lyria 4 request (45s–5 min)
    } else if (adapter.id === 'google_lyria_3') {
      unitCostUsd = durationSec <= 35 ? 0.04 : 0.12;
    } else if (adapter.id === 'elevenlabs_music') {
      unitCostUsd = Number(((durationSec / 60) * 0.15).toFixed(4));
    } else {
      unitCostUsd = caps.estimatedCostPerPreviewUsd;
    }

    const totalEstimatedUsd = Number((unitCostUsd * count).toFixed(4));
    const totalEstimatedSar = Number((totalEstimatedUsd * USD_TO_SAR).toFixed(2));

    return {
      providerId: adapter.id,
      providerName: adapter.name,
      isTrueSingingProvider: caps.supportsTrueMelodicSinging,
      isConfiguredOnServer: caps.isConfigured,
      requiresPaidApproval: caps.requiresPaidApproval,
      conceptCount: count,
      durationSec,
      unitCostUsd,
      totalEstimatedUsd,
      totalEstimatedSar,
      breakdownAr: `${count} تصورات × $${unitCostUsd.toFixed(3)} (~${totalEstimatedSar.toFixed(2)} ر.س) عبر ${adapter.name}`,
      pricingDisclaimerAr: caps.isConfigured
        ? 'تكلفة تقديرية حسب تسعير المزود الرسمي؛ لا يُخصم شيء إلا عند تنفيذ التوليد الفعلي.'
        : 'المزود المدفوع مغلق حالياً (بوابة الموافقة) — لن يتم تنفيذ أي استدعاء مدفوع أو خصم رصيد قبل تفعيل المفتاح وموافقتك.',
    };
  }

  estimateEditOperation(input: {
    providerId?: string;
    operation: StudioEditOperation;
  }): {
    providerId: string;
    operation: StudioEditOperation;
    estimatedUsd: number;
    estimatedSar: number;
    supportedByProvider: boolean;
    noteAr: string;
  } {
    const adapter = getProviderAdapter(input.providerId || 'google_lyria_4') || getProviderAdapter('google_lyria_4')!;
    const caps = adapter.getCapabilities();

    const supported =
      input.operation === 'inpaint_section' ||
      input.operation === 'edit_lyrics_section' ||
      input.operation === 'change_performance_emotion'
        ? Boolean(caps.supportsSectionRegeneration)
        : input.operation === 'extend_song'
        ? Boolean(caps.supportsSongExtension)
        : input.operation === 'isolate_stem' || input.operation === 'swap_stem'
        ? Boolean(caps.supportsStemSeparation)
        : input.operation === 'remove_vocals_instrumental'
        ? Boolean(caps.supportsInstrumentalVersion)
        : false;

    const estimatedUsd = supported ? caps.estimatedCostPerEditUsd ?? caps.estimatedCostPerFullTrackUsd : 0;
    const estimatedSar = Number((estimatedUsd * USD_TO_SAR).toFixed(2));

    return {
      providerId: adapter.id,
      operation: input.operation,
      estimatedUsd,
      estimatedSar,
      supportedByProvider: supported,
      noteAr: supported
        ? `تعديل متعدد الجولات عبر ${adapter.name} (~$${estimatedUsd.toFixed(2)} / ~${estimatedSar.toFixed(2)} ر.س).`
        : `مزود ${adapter.name} لا يدعم عملية (${input.operation}) مباشرة — استخدم المزود الرئيسي Google Lyria 4.`,
    };
  }
}

export const costEstimationService = new CostEstimationService();
