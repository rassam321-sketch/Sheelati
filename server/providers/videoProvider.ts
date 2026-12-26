import { VideoProjectConfig, VideoProvider } from './types';

/**
 * Future-ready VideoProvider abstraction designed for Google Veo or external
 * server-side video rendering pipelines. Explicitly reports Coming Soon in V1
 * without faking video rendering.
 */
export class ComingSoonVideoProvider implements VideoProvider {
  readonly id = 'sheelati_video_veo_adapter';
  readonly name = 'Sheelati Video Studio (Google Veo / Cloud Renderer — Coming Soon)';
  readonly status = 'coming_soon' as const;

  async createProject(_config: VideoProjectConfig) {
    return {
      status: 'coming_soon' as const,
      message: 'استوديو الفيديو قيد التطوير للإصدار القادم (V2). يمكنك حفظ مسودة المشروع الآن في مكتبتك.',
    };
  }

  async addImages(_projectId: string, _imageIds: string[]) {
    return {
      status: 'coming_soon' as const,
      message: 'معالجة الصور ومزامنة الانتقالات ستكون متاحة عند تفعيل محرك الفيديو في الإصدار القادم.',
    };
  }

  async synchronizeAudio(_projectId: string, _audioDurationSec: number) {
    return {
      status: 'coming_soon' as const,
      message: 'مزامنة الإيقاع التلقائية مع الصور قريباً في استوديو الفيديو.',
    };
  }

  async renderVideo(_projectId: string, _resolution: '1080p' | '4k') {
    return {
      status: 'coming_soon' as const,
      message: 'تصدير MP4 بجودة HD و 4K غير مفعل حالياً في الإصدار الأول (V1).',
    };
  }
}

export const videoProvider = new ComingSoonVideoProvider();
