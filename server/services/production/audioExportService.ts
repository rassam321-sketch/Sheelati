import { getProviderAdapter } from '../../providers/adapters/providerRegistry';
import { getPrivateAudioRecord } from '../privateAudioStorage';
import { generationJobService } from './generationJobService';

export type ExportPackageKind =
  | 'master_wav'
  | 'master_mp3'
  | 'instrumental_only'
  | 'vocal_stem_only';

export interface ExportManifestItem {
  kind: ExportPackageKind;
  labelAr: string;
  labelEn: string;
  availableNow: boolean;
  requiresPaidProvider: boolean;
  downloadUrl?: string;
  noteAr: string;
}

/**
 * 7. AudioExportService
 * Manages final master export options (WAV, MP3, Instrumental, Vocal Stem) with strict ownership
 * checks and honest capability reporting per provider and job state.
 */
export class AudioExportService {
  getExportManifest(input: {
    ownerId: string;
    jobId: string;
    variant: 'A' | 'B' | 'C';
  }): {
    ok: boolean;
    error?: string;
    providerId?: string;
    items: ExportManifestItem[];
  } {
    const job = generationJobService.getJobForOwner(input.jobId, input.ownerId);
    if (!job) {
      return { ok: false, error: 'لم يتم العثور على مهمة الإنتاج المطلوبة.', items: [] };
    }

    const adapter = getProviderAdapter(job.providerId) || getProviderAdapter('google_lyria_4')!;
    const caps = adapter.getCapabilities();
    const concept = job.concepts.find((c) => c.variant === input.variant);
    const hasStoredAudio = Boolean(
      concept?.assetId && concept.status === 'ready' && getPrivateAudioRecord(concept.assetId)
    );
    const assetUrl = hasStoredAudio && concept?.assetId ? `/api/music/assets/${concept.assetId}` : undefined;

    const items: ExportManifestItem[] = [
      {
        kind: 'master_wav',
        labelAr: 'ماستر استوديوي WAV عالي الجودة',
        labelEn: 'Studio Master WAV',
        availableNow: hasStoredAudio && caps.outputMimeType === 'audio/wav',
        requiresPaidProvider: true,
        downloadUrl:
          hasStoredAudio && caps.outputMimeType === 'audio/wav' ? assetUrl : undefined,
        noteAr: hasStoredAudio
          ? 'جاهز للتنزيل بصيغة WAV غير مضغوطة.'
          : 'يُتاح تلقائياً فور توليد العمل عبر Google Lyria 4.',
      },
      {
        kind: 'master_mp3',
        labelAr: 'نسخة MP3 جاهزة للنشر والمشاركة',
        labelEn: 'Distribution Master MP3',
        availableNow: hasStoredAudio,
        requiresPaidProvider: true,
        downloadUrl: hasStoredAudio ? assetUrl : undefined,
        noteAr: hasStoredAudio
          ? 'جاهزة للنشر على المنصات الرقمية ومواقع التواصل.'
          : 'تُتاح فور اعتماد التوليد الفعلي.',
      },
      {
        kind: 'instrumental_only',
        labelAr: 'نسخة موسيقية بدون غناء (Instrumental)',
        labelEn: 'Instrumental / Karaoke Version',
        availableNow: Boolean(caps.supportsInstrumentalVersion && caps.isConfigured && hasStoredAudio),
        requiresPaidProvider: true,
        noteAr: caps.supportsInstrumentalVersion
          ? 'يدعمها المزود عبر عزل الغناء أو توليد نسخة موسيقية متطابقة.'
          : 'غير مدعومة في المزود الحالي.',
      },
      {
        kind: 'vocal_stem_only',
        labelAr: 'فصل مسارات الصوت والآلات (Stems)',
        labelEn: 'Separated Vocal & Music Stems',
        availableNow: Boolean(caps.supportsStemSeparation && caps.isConfigured && hasStoredAudio),
        requiresPaidProvider: true,
        noteAr: caps.supportsStemSeparation
          ? 'مدعوم عبر Google Lyria 4 (عزل مسار فردي في كل جولة).'
          : 'فصل المسارات غير مدعوم في هذا المزود (متاح في Google Lyria 4).',
      },
    ];

    return { ok: true, providerId: adapter.id, items };
  }
}

export const audioExportService = new AudioExportService();
