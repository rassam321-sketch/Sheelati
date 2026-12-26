import { createPersistentMapStore } from '../persistentStore';
import { ACESTEP_LICENSE, ACESTEP_OFFICIAL_REPO_URL, aceStepProvider } from './aceStepProvider';
import { lyriaProvider } from './lyriaProvider';
import { providerHealthCheck } from './providerHealthCheck';
import {
  EngineStatsRecord,
  MusicEngineProviderId,
  MusicProviderDescriptor,
  UnifiedJobStatus,
} from './types';

const statsStore = createPersistentMapStore<EngineStatsRecord>('sheelati_music_engine_registry');

function ensureStatsRecord(providerId: MusicEngineProviderId): EngineStatsRecord {
  const existing = statsStore.get(providerId);
  if (existing) return existing;

  const defaultEnabled =
    providerId === 'google_lyria_4' ? true : true; // ACE-Step selectable in studio; reports disconnected honestly until GPU URL is set

  const initial: EngineStatsRecord = {
    providerId,
    enabled: defaultEnabled,
    totalJobs: 0,
    successCount: 0,
    failureCount: 0,
    cancelledCount: 0,
    totalGenerationMs: 0,
    avgGenerationMs: 0,
    updatedAt: new Date().toISOString(),
  };
  statsStore.set(providerId, initial);
  return initial;
}

/**
 * SHEELATI AI MUSIC ENGINE — MusicProviderRegistry
 *
 * Independently tracks configuration, enable/disable state, health snapshots,
 * and execution telemetry for Google Lyria 4 and ACE-Step 1.5.
 * NEVER stores API keys or secrets in persistent JSON files.
 */
export class MusicProviderRegistry {
  isProviderEnabled(providerId: MusicEngineProviderId): boolean {
    return ensureStatsRecord(providerId).enabled;
  }

  setProviderEnabled(providerId: MusicEngineProviderId, enabled: boolean): EngineStatsRecord {
    const rec = ensureStatsRecord(providerId);
    const updated: EngineStatsRecord = {
      ...rec,
      enabled: Boolean(enabled),
      updatedAt: new Date().toISOString(),
    };
    statsStore.set(providerId, updated);
    return updated;
  }

  getStats(providerId: MusicEngineProviderId): EngineStatsRecord {
    return ensureStatsRecord(providerId);
  }

  recordJobOutcome(input: {
    providerId: MusicEngineProviderId;
    jobId: string;
    status: UnifiedJobStatus;
    durationMs?: number;
    errorMessage?: string;
  }): EngineStatsRecord {
    const rec = ensureStatsRecord(input.providerId);
    const totalJobs = rec.totalJobs + 1;
    const successCount = rec.successCount + (input.status === 'COMPLETED' ? 1 : 0);
    const failureCount = rec.failureCount + (input.status === 'FAILED' ? 1 : 0);
    const cancelledCount = rec.cancelledCount + (input.status === 'CANCELLED' ? 1 : 0);

    const addedMs =
      input.status === 'COMPLETED' && typeof input.durationMs === 'number' && input.durationMs > 0
        ? input.durationMs
        : 0;
    const totalGenerationMs = rec.totalGenerationMs + addedMs;
    const avgGenerationMs = successCount > 0 ? Math.round(totalGenerationMs / successCount) : 0;

    const updated: EngineStatsRecord = {
      ...rec,
      totalJobs,
      successCount,
      failureCount,
      cancelledCount,
      totalGenerationMs,
      avgGenerationMs,
      lastJobId: input.jobId,
      lastJobStatus: input.status,
      lastGenerationAt: new Date().toISOString(),
      lastError: input.status === 'FAILED' ? input.errorMessage?.slice(0, 300) : rec.lastError,
      updatedAt: new Date().toISOString(),
    };

    statsStore.set(input.providerId, updated);
    return updated;
  }

  async listProviders(options?: { liveHealthCheck?: boolean }): Promise<MusicProviderDescriptor[]> {
    const lyriaStats = ensureStatsRecord('google_lyria_4');
    const aceStats = ensureStatsRecord('ace_step_1_5');

    const lyriaHealth = lyriaProvider.getHealthSnapshot();
    const aceHealth = options?.liveHealthCheck
      ? await providerHealthCheck.checkAceStepHealth(aceStats.enabled)
      : providerHealthCheck.getCachedAceStepHealth(aceStats.enabled);

    const aceCfg = aceStepProvider.getConfig();

    return [
      {
        providerId: 'google_lyria_4',
        name: lyriaProvider.displayName,
        nameAr: lyriaProvider.displayNameAr,
        modelVersion: lyriaHealth.modelVersion,
        enabled: lyriaStats.enabled,
        connected: lyriaHealth.connected,
        statusLabelAr: lyriaHealth.statusLabelAr,
        supportsArabicSinging: true,
        supportsCustomArabicLyrics: true,
        supportsThreeIndependentPreviews: true,
        supportsListeningOnlyPreviews: true,
        supportsPostProcessing: false,
        officialRepoOrDocsUrl: lyriaProvider.officialDocsUrl,
        licenseAr: 'رخصة Google Gemini API التجارية',
        endpointMasked: lyriaHealth.endpointMasked,
        health: lyriaHealth,
        stats: lyriaStats,
      },
      {
        providerId: 'ace_step_1_5',
        name: aceStepProvider.displayName,
        nameAr: aceStepProvider.displayNameAr,
        modelVersion: aceCfg.modelVersion,
        enabled: aceStats.enabled,
        connected: aceHealth.connected,
        statusLabelAr: aceHealth.statusLabelAr,
        supportsArabicSinging: true,
        supportsCustomArabicLyrics: true,
        supportsThreeIndependentPreviews: true,
        supportsListeningOnlyPreviews: true,
        supportsPostProcessing: true,
        officialRepoOrDocsUrl: ACESTEP_OFFICIAL_REPO_URL,
        licenseAr: ACESTEP_LICENSE,
        endpointMasked: aceCfg.endpointMasked,
        health: aceHealth,
        stats: aceStats,
      },
    ];
  }
}

export const musicProviderRegistry = new MusicProviderRegistry();
