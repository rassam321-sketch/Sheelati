import { StudioType } from '../../providers/adapters/types';
import {
  findVoiceProfile,
  listVoicesForStudio,
  resolveVoiceProfileStrict,
  STANDARDIZED_VOICE_PROFILES,
  StandardizedVoiceProfile,
  VoiceGender,
} from '../voiceProfileEngine';
import { getSubGenreDefinition } from './studioCatalog';

/**
 * 4. VoiceProfileService
 * Manages original licensed male & female vocal personas, enforces studio/sub-genre gender
 * suitability, guarantees zero real-artist impersonation, and tracks singer consistency support.
 */
export class VoiceProfileService {
  getAllProfiles(): StandardizedVoiceProfile[] {
    return STANDARDIZED_VOICE_PROFILES;
  }

  getVoicesForStudio(input: {
    studioType: StudioType;
    subGenre?: string;
    gender?: VoiceGender;
    providerId?: string;
  }): {
    voices: StandardizedVoiceProfile[];
    femaleVoicesEligible: boolean;
  } {
    const sub = getSubGenreDefinition(input.studioType, input.subGenre);
    const base = listVoicesForStudio({
      studioType: input.studioType,
      gender: input.gender,
      providerId: input.providerId,
    });

    const filtered = sub.allowFemaleVoices
      ? base
      : base.filter((v) => v.gender !== 'female');

    return {
      voices: filtered,
      femaleVoicesEligible: sub.allowFemaleVoices,
    };
  }

  resolveForGeneration(voiceId: string | undefined, providerId: string) {
    return resolveVoiceProfileStrict(voiceId, providerId);
  }

  getById(voiceId?: string): StandardizedVoiceProfile | null {
    return findVoiceProfile(voiceId);
  }

  verifyNoArtistImpersonation(): { passed: boolean; count: number } {
    const allClean = STANDARDIZED_VOICE_PROFILES.every(
      (v) => v.isRealArtistImpersonation === false
    );
    return { passed: allClean, count: STANDARDIZED_VOICE_PROFILES.length };
  }
}

export const voiceProfileService = new VoiceProfileService();
