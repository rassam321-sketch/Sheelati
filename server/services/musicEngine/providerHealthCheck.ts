import { ACESTEP_LICENSE, ACESTEP_OFFICIAL_REPO_URL, aceStepProvider } from './aceStepProvider';
import { lyriaProvider } from './lyriaProvider';
import { MusicEngineProviderId, ProviderHealthSnapshot } from './types';

/**
 * SHEELATI AI MUSIC ENGINE — ProviderHealthCheck
 *
 * Performs honest, live health verification for ACE-Step 1.5 and Google Lyria 4.
 * Never fabricates a "connected" status when no live server responds.
 */
export class ProviderHealthCheckService {
  private lastAceStepHealth: ProviderHealthSnapshot | null = null;

  async checkAceStepHealth(enabledFlag: boolean): Promise<ProviderHealthSnapshot> {
    const cfg = aceStepProvider.getConfig();
    const checkedAt = new Date().toISOString();

    if (!enabledFlag) {
      const snapshot: ProviderHealthSnapshot = {
        providerId: 'ace_step_1_5',
        displayName: aceStepProvider.displayName,
        displayNameAr: aceStepProvider.displayNameAr,
        modelVersion: cfg.modelVersion,
        enabled: false,
        configured: cfg.configured,
        connected: false,
        status: 'disabled',
        statusLabelAr: 'متوقف من لوحة الإدارة',
        endpointMasked: cfg.endpointMasked,
        officialRepoUrl: ACESTEP_OFFICIAL_REPO_URL,
        license: ACESTEP_LICENSE,
        estimatedOperatingCostNoteAr:
          'مجاني الترخيص (MIT) — تكلفة استضافة خادم GPU ذاتي تبدأ تقريباً من $0.20–$0.50/ساعة عند التشغيل (RunPod / Modal / Vast.ai).',
        remediationAr: 'المحرك موقوف حالياً من قبل الإدارة. قم بتفعيله من لوحة التحكم بعد ربط خادم GPU.',
        checkedAt,
      };
      this.lastAceStepHealth = snapshot;
      return snapshot;
    }

    if (!cfg.configured) {
      const snapshot: ProviderHealthSnapshot = {
        providerId: 'ace_step_1_5',
        displayName: aceStepProvider.displayName,
        displayNameAr: aceStepProvider.displayNameAr,
        modelVersion: cfg.modelVersion,
        enabled: enabledFlag,
        configured: false,
        connected: false,
        status: 'disconnected',
        statusLabelAr: 'غير متصل — يتطلب عنوان خادم GPU',
        endpointMasked: cfg.endpointMasked,
        officialRepoUrl: ACESTEP_OFFICIAL_REPO_URL,
        license: ACESTEP_LICENSE,
        estimatedOperatingCostNoteAr:
          'مجاني الترخيص (MIT) — يتطلب خادم GPU يعمل بـ uv run acestep-api (بطاقة >= 6–12GB VRAM، نحو $0.20–$0.50/ساعة عند الطلب).',
        remediationAr:
          'لتفعيل التوليد الحقيقي: شغّل خادم ACE-Step 1.5 الرسمي (uv run acestep-api على منفذ 8001) على خادم GPU، ثم أضف ACESTEP_API_BASE_URL (و ACESTEP_API_KEY اختيارياً) في متغيرات بيئة الخادم.',
        errorDetail: cfg.validationError,
        checkedAt,
      };
      this.lastAceStepHealth = snapshot;
      return snapshot;
    }

    const ping = await aceStepProvider.pingHealth();
    const snapshot: ProviderHealthSnapshot = {
      providerId: 'ace_step_1_5',
      displayName: aceStepProvider.displayName,
      displayNameAr: aceStepProvider.displayNameAr,
      modelVersion: cfg.modelVersion,
      enabled: enabledFlag,
      configured: true,
      connected: ping.connected,
      status: ping.connected ? 'connected' : 'disconnected',
      statusLabelAr: ping.connected ? 'متصل وجاهز للتوليد الحقيقي' : 'غير متصل بالخادم',
      endpointMasked: cfg.endpointMasked,
      officialRepoUrl: ACESTEP_OFFICIAL_REPO_URL,
      license: ACESTEP_LICENSE,
      latencyMs: ping.latencyMs,
      loadedModels: ping.loadedModels,
      gpuMetrics: ping.gpuMetrics,
      estimatedOperatingCostNoteAr:
        'مجاني الترخيص (MIT) — تكلفة تشغيل خادم GPU الذاتي فقط (~$0.20–$0.50/ساعة حسب مزود الـ GPU).',
      remediationAr: ping.connected
        ? undefined
        : 'الخادم المضبوط في ACESTEP_API_BASE_URL لا يستجيب حالياً. تأكد من تشغيل خدمة uv run acestep-api وفتح المنفذ وصحة ACESTEP_API_KEY.',
      errorDetail: ping.errorDetail,
      checkedAt,
    };

    this.lastAceStepHealth = snapshot;
    return snapshot;
  }

  getCachedAceStepHealth(enabledFlag: boolean): ProviderHealthSnapshot {
    if (this.lastAceStepHealth && this.lastAceStepHealth.enabled === enabledFlag) {
      return this.lastAceStepHealth;
    }
    const cfg = aceStepProvider.getConfig();
    return {
      providerId: 'ace_step_1_5',
      displayName: aceStepProvider.displayName,
      displayNameAr: aceStepProvider.displayNameAr,
      modelVersion: cfg.modelVersion,
      enabled: enabledFlag,
      configured: cfg.configured,
      connected: false,
      status: !enabledFlag ? 'disabled' : 'disconnected',
      statusLabelAr: !enabledFlag
        ? 'متوقف من لوحة الإدارة'
        : cfg.configured
        ? 'بانتظار فحص الاتصال الحي'
        : 'غير متصل — يتطلب عنوان خادم GPU',
      endpointMasked: cfg.endpointMasked,
      officialRepoUrl: ACESTEP_OFFICIAL_REPO_URL,
      license: ACESTEP_LICENSE,
      estimatedOperatingCostNoteAr:
        'مجاني الترخيص (MIT) — يتطلب خادم GPU ذاتي (uv run acestep-api، بطاقة >= 6–12GB VRAM).',
      remediationAr:
        'شغّل خادم ACE-Step 1.5 الرسمي على خادم GPU واضبط ACESTEP_API_BASE_URL في متغيرات بيئة الخادم.',
      checkedAt: new Date().toISOString(),
    };
  }

  async checkProvider(
    providerId: MusicEngineProviderId,
    enabledFlag: boolean
  ): Promise<ProviderHealthSnapshot> {
    if (providerId === 'google_lyria_4') {
      return lyriaProvider.getHealthSnapshot();
    }
    return this.checkAceStepHealth(enabledFlag);
  }
}

export const providerHealthCheck = new ProviderHealthCheckService();
