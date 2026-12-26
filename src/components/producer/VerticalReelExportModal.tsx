import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Lock,
  Share2,
  Square,
  X,
} from 'lucide-react';

interface VerticalReelExportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitleAr: string;
  coverSrc: string;
  approvedLyrics: string;
  audioBlobUrl: string | null;
  hasRealAudio: boolean;
  durationSec: number;
}

type ReelThemeId = 'obsidian_gold' | 'diriyah_sand' | 'royal_emerald';
type ClipLengthOption = 15 | 30 | 60 | 0; // 0 = full track

interface ReelThemeConfig {
  id: ReelThemeId;
  labelAr: string;
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  glowColor: string;
  accent: string;
  accentSoft: string;
  textPrimary: string;
  textSecondary: string;
  frameStroke: string;
}

const REEL_THEMES: ReelThemeConfig[] = [
  {
    id: 'obsidian_gold',
    labelAr: 'ليلة ذهبية',
    bgTop: '#0B0D14',
    bgMid: '#15120B',
    bgBottom: '#07080C',
    glowColor: 'rgba(212, 168, 83, 0.22)',
    accent: '#E2B45A',
    accentSoft: 'rgba(226, 180, 90, 0.32)',
    textPrimary: '#F7F3EA',
    textSecondary: '#C8BFA9',
    frameStroke: 'rgba(212, 168, 83, 0.55)',
  },
  {
    id: 'diriyah_sand',
    labelAr: 'أصالة الدرعية',
    bgTop: '#1A130D',
    bgMid: '#261A10',
    bgBottom: '#100B07',
    glowColor: 'rgba(224, 159, 79, 0.24)',
    accent: '#F0BD73',
    accentSoft: 'rgba(240, 189, 115, 0.34)',
    textPrimary: '#FAF4E8',
    textSecondary: '#D8C3A4',
    frameStroke: 'rgba(240, 189, 115, 0.55)',
  },
  {
    id: 'royal_emerald',
    labelAr: 'فخامة ملكية',
    bgTop: '#071511',
    bgMid: '#0E241C',
    bgBottom: '#050E0B',
    glowColor: 'rgba(212, 168, 83, 0.20)',
    accent: '#DFB65E',
    accentSoft: 'rgba(52, 211, 153, 0.28)',
    textPrimary: '#F4F7F5',
    textSecondary: '#B9CFC4',
    frameStroke: 'rgba(223, 182, 94, 0.55)',
  },
];

const CANVAS_W = 720;
const CANVAS_H = 1280;

function formatSecShort(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function splitLyricsIntoSlides(rawLyrics: string): string[][] {
  const lines = rawLyrics
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\[.*\]$/.test(l));
  if (lines.length === 0) return [];
  const slides: string[][] = [];
  for (let i = 0; i < lines.length; i += 2) {
    slides.push(lines.slice(i, i + 2));
  }
  return slides;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function pickSupportedVideoMime(): { mimeType: string; ext: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', ext: 'webm' };
  }
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: '', ext: 'webm' };
}

export const VerticalReelExportModal: React.FC<VerticalReelExportModalProps> = ({
  open,
  onClose,
  title,
  subtitleAr,
  coverSrc,
  approvedLyrics,
  audioBlobUrl,
  hasRealAudio,
  durationSec,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coverImgRef = useRef<HTMLImageElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [themeId, setThemeId] = useState<ReelThemeId>('obsidian_gold');
  const [clipLength, setClipLength] = useState<ClipLengthOption>(30);
  const [showLyrics, setShowLyrics] = useState(true);
  const [showWaveform, setShowWaveform] = useState(true);
  const [dedicationLine, setDedicationLine] = useState('');
  const [coverReady, setCoverReady] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [exportedExt, setExportedExt] = useState<'mp4' | 'webm'>('webm');
  const [exportError, setExportError] = useState<string | null>(null);

  const theme = useMemo(
    () => REEL_THEMES.find((t) => t.id === themeId) || REEL_THEMES[0],
    [themeId]
  );

  const lyricSlides = useMemo(() => splitLyricsIntoSlides(approvedLyrics), [approvedLyrics]);

  const effectiveTargetDuration = useMemo(() => {
    const base = Math.max(10, Math.round(durationSec || 30));
    if (clipLength === 0) return base;
    return Math.min(clipLength, base);
  }, [clipLength, durationSec]);

  // Load album cover image for canvas rendering
  useEffect(() => {
    if (!open) return;
    setCoverReady(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      coverImgRef.current = img;
      setCoverReady(true);
    };
    img.onerror = () => {
      coverImgRef.current = null;
      setCoverReady(false);
    };
    img.src = coverSrc;
  }, [open, coverSrc]);

  const stopRecordingCleanup = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.src = '';
      } catch {
        // ignore
      }
      audioElRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
  }, []);

  // Revoke generated video URL on cleanup/unmount
  useEffect(() => {
    return () => {
      stopRecordingCleanup();
      if (exportedVideoUrl) URL.revokeObjectURL(exportedVideoUrl);
    };
  }, [stopRecordingCleanup, exportedVideoUrl]);

  const drawFrame = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      elapsedSec: number,
      totalSec: number,
      frequencyBins?: Uint8Array
    ) => {
      // 1. Background luxury vertical gradient
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, theme.bgTop);
      grad.addColorStop(0.52, theme.bgMid);
      grad.addColorStop(1, theme.bgBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Soft warm radial aura behind cover
      const glow = ctx.createRadialGradient(
        CANVAS_W / 2,
        420,
        40,
        CANVAS_W / 2,
        420,
        360
      );
      glow.addColorStop(0, theme.glowColor);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle architectural outer hairline border
      ctx.strokeStyle = theme.frameStroke;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(28, 28, CANVAS_W - 56, CANVAS_H - 56);

      // 2. Top brand kicker & optional dedication
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.accent;
      ctx.font = '700 22px "Tajawal", "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText('شيلتي · SHEELATI AI', CANVAS_W / 2, 92);

      if (dedicationLine.trim()) {
        ctx.fillStyle = theme.textSecondary;
        ctx.font = '600 22px "IBM Plex Sans Arabic", sans-serif';
        ctx.fillText(dedicationLine.trim().slice(0, 48), CANVAS_W / 2, 134);
      }
      ctx.restore();

      // 3. Centered Cover Art (rounded square with golden ring)
      const coverSize = 370;
      const coverX = (CANVAS_W - coverSize) / 2;
      const coverY = 175;
      const radius = 34;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(coverX + radius, coverY);
      ctx.arcTo(coverX + coverSize, coverY, coverX + coverSize, coverY + coverSize, radius);
      ctx.arcTo(coverX + coverSize, coverY + coverSize, coverX, coverY + coverSize, radius);
      ctx.arcTo(coverX, coverY + coverSize, coverX, coverY, radius);
      ctx.arcTo(coverX, coverY, coverX + coverSize, coverY, radius);
      ctx.closePath();
      ctx.clip();

      if (coverImgRef.current && coverImgRef.current.complete && coverImgRef.current.naturalWidth > 0) {
        ctx.drawImage(coverImgRef.current, coverX, coverY, coverSize, coverSize);
      } else {
        const fallbackGrad = ctx.createLinearGradient(
          coverX,
          coverY,
          coverX + coverSize,
          coverY + coverSize
        );
        fallbackGrad.addColorStop(0, '#1D1810');
        fallbackGrad.addColorStop(1, '#0F121A');
        ctx.fillStyle = fallbackGrad;
        ctx.fillRect(coverX, coverY, coverSize, coverSize);
        ctx.fillStyle = theme.accent;
        ctx.textAlign = 'center';
        ctx.font = '800 54px "Tajawal", sans-serif';
        ctx.fillText('شيلتي', CANVAS_W / 2, coverY + coverSize / 2 + 18);
      }
      ctx.restore();

      // Outer golden frame around cover
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(coverX + radius, coverY);
      ctx.arcTo(coverX + coverSize, coverY, coverX + coverSize, coverY + coverSize, radius);
      ctx.arcTo(coverX + coverSize, coverY + coverSize, coverX, coverY + coverSize, radius);
      ctx.arcTo(coverX, coverY + coverSize, coverX, coverY, radius);
      ctx.arcTo(coverX, coverY, coverX + coverSize, coverY, radius);
      ctx.closePath();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      // 4. Track Title & Clean Unboxed Subtitle
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textPrimary;
      ctx.font = '800 42px "Tajawal", "IBM Plex Sans Arabic", sans-serif';
      const titleLines = wrapCanvasText(ctx, title || 'شيلة جديدة', CANVAS_W - 110).slice(0, 2);
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, CANVAS_W / 2, 616 + idx * 52);
      });

      const subtitleY = 616 + titleLines.length * 52 + 8;
      ctx.fillStyle = theme.textSecondary;
      ctx.font = '500 22px "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(subtitleAr || 'شيلة سعودية أصيلة · Google Lyria 4', CANVAS_W / 2, subtitleY);
      ctx.restore();

      // 5. Reactive Audio Waveform Visualizer
      if (showWaveform) {
        const barCount = 34;
        const barWidth = 8;
        const barGap = 8;
        const totalWaveWidth = barCount * (barWidth + barGap) - barGap;
        const startX = (CANVAS_W - totalWaveWidth) / 2;
        const waveCenterY = 815;
        const maxBarHeight = 112;

        for (let i = 0; i < barCount; i++) {
          let level = 0.22;
          if (frequencyBins && frequencyBins.length > 0) {
            const binIndex = Math.min(
              frequencyBins.length - 1,
              Math.floor((i / barCount) * (frequencyBins.length * 0.65))
            );
            level = Math.max(0.12, frequencyBins[binIndex] / 255);
          } else {
            // Balanced symmetric preview profile when idle
            const distFromCenter = Math.abs(i - (barCount - 1) / 2) / (barCount / 2);
            const harmonic = 0.55 + 0.45 * Math.sin(elapsedSec * 3.2 + i * 0.48);
            level = Math.max(0.14, (1 - distFromCenter * 0.62) * harmonic * 0.78);
          }

          const h = Math.max(12, level * maxBarHeight);
          const x = startX + i * (barWidth + barGap);
          const y = waveCenterY - h / 2;

          ctx.fillStyle = i % 3 === 0 ? theme.accent : theme.accentSoft;
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, h, 4);
          ctx.fill();
        }
      }

      // 6. Synced Arabic Lyrics Panel
      if (showLyrics && lyricSlides.length > 0) {
        const safeTotal = Math.max(1, totalSec);
        const slideIdx = Math.min(
          lyricSlides.length - 1,
          Math.floor((elapsedSec / safeTotal) * lyricSlides.length)
        );
        const activeSlide = lyricSlides[slideIdx] || lyricSlides[0];

        ctx.save();
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '700 30px "IBM Plex Sans Arabic", "Tajawal", sans-serif';

        const baseLyricsY = showWaveform ? 965 : 860;
        let cursorY = baseLyricsY;
        for (const verseLine of activeSlide) {
          const wrapped = wrapCanvasText(ctx, verseLine, CANVAS_W - 120).slice(0, 2);
          for (const wLine of wrapped) {
            ctx.fillText(wLine, CANVAS_W / 2, cursorY);
            cursorY += 46;
          }
          cursorY += 8;
        }
        ctx.restore();
      }

      // 7. Bottom Progress Bar & Clean Timecode
      const barLeft = 72;
      const barRight = CANVAS_W - 72;
      const barW = barRight - barLeft;
      const barY = 1168;
      const progress = Math.max(0, Math.min(1, totalSec > 0 ? elapsedSec / totalSec : 0));

      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.roundRect(barLeft, barY, barW, 6, 3);
      ctx.fill();

      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.roundRect(barLeft, barY, Math.max(10, barW * progress), 6, 3);
      ctx.fill();

      ctx.save();
      ctx.fillStyle = theme.textSecondary;
      ctx.font = '500 20px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(formatSecShort(elapsedSec), barLeft, barY + 38);
      ctx.textAlign = 'right';
      ctx.fillText(formatSecShort(totalSec), barRight, barY + 38);
      ctx.restore();
    },
    [theme, dedicationLine, title, subtitleAr, showWaveform, showLyrics, lyricSlides]
  );

  // Idle live visual preview loop (while modal is open and not actively recording)
  useEffect(() => {
    if (!open || isRecording) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const startTs = performance.now();
    let frameId = 0;

    const renderIdle = (now: number) => {
      const t = ((now - startTs) / 1000) % Math.max(10, effectiveTargetDuration);
      drawFrame(ctx, t, effectiveTargetDuration);
      frameId = requestAnimationFrame(renderIdle);
    };
    frameId = requestAnimationFrame(renderIdle);

    return () => cancelAnimationFrame(frameId);
  }, [open, isRecording, drawFrame, effectiveTargetDuration, coverReady]);

  const handleStartExport = async () => {
    setExportError(null);
    if (!hasRealAudio || !audioBlobUrl) {
      setExportError('يتطلب تصدير الفيديو وجود تسجيل غنائي حقيقي مكتمل من Google Lyria 4.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setExportError('متصفحك الحالي لا يدعم تسجيل الفيديو داخل المتصفح (MediaRecorder). جرّب Chrome أو Safari الحديث.');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
    }

    try {
      setIsRecording(true);
      setRecordProgress(0);

      const audioEl = new Audio(audioBlobUrl);
      audioEl.crossOrigin = 'anonymous';
      audioElRef.current = audioEl;

      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtxCtor();
      audioCtxRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const sourceNode = audioCtx.createMediaElementSource(audioEl);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;
      const freqBins = new Uint8Array(analyser.frequencyBinCount);

      const streamDest = audioCtx.createMediaStreamDestination();
      sourceNode.connect(analyser);
      analyser.connect(streamDest);
      analyser.connect(audioCtx.destination);

      const canvasStream = canvas.captureStream(30);
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...streamDest.stream.getAudioTracks(),
      ]);

      const { mimeType, ext } = pickSupportedVideoMime();
      setExportedExt(ext);
      const chunks: BlobPart[] = [];
      const recorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 4_500_000 })
        : new MediaRecorder(combinedStream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        const finalType = mimeType || `video/${ext}`;
        const blob = new Blob(chunks, { type: finalType });
        const url = URL.createObjectURL(blob);
        setExportedVideoUrl(url);
        setIsRecording(false);
        setRecordProgress(100);
      };

      recorder.start(250);
      await audioEl.play();

      const maxSeconds = effectiveTargetDuration;
      const loop = () => {
        if (!recorderRef.current || recorderRef.current.state !== 'recording') return;
        const cur = audioEl.currentTime || 0;
        analyser.getByteFrequencyData(freqBins);
        drawFrame(ctx, cur, maxSeconds, freqBins);
        setRecordProgress(Math.min(99, Math.round((cur / maxSeconds) * 100)));

        if (cur >= maxSeconds || audioEl.ended) {
          stopRecordingCleanup();
          return;
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      stopRecordingCleanup();
      setIsRecording(false);
      setExportError(
        err instanceof Error
          ? err.message
          : 'تعذر بدء تسجيل الفيديو. تأكد من السماح بتشغيل الصوت في المتصفح.'
      );
    }
  };

  const handleDownloadExported = () => {
    if (!exportedVideoUrl) return;
    const safeName = (title || 'sheelati-reel')
      .replace(/[\\/:*?"<>|]+/g, '')
      .trim()
      .slice(0, 50);
    const a = document.createElement('a');
    a.href = exportedVideoUrl;
    a.download = `${safeName || 'sheelati-reel'}-9x16.${exportedExt}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleNativeShare = async () => {
    if (!exportedVideoUrl || typeof navigator === 'undefined' || !navigator.share) return;
    try {
      const resp = await fetch(exportedVideoUrl);
      const blob = await resp.blob();
      const file = new File([blob], `sheelati-reel.${exportedExt}`, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: title || 'شيلة من شيلتي AI',
          text: `${title || 'شيلتي الجديدة'} — تم إنتاجها عبر شيلتي AI`,
          files: [file],
        });
      } else {
        handleDownloadExported();
      }
    } catch {
      // User dismissed native share sheet
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vertical-reel-modal-title"
    >
      <div className="w-full sm:max-w-4xl max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[#262C3D] bg-[#0D1018] p-4 sm:p-6 space-y-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1D2231]">
          <div className="min-w-0">
            <h3
              id="vertical-reel-modal-title"
              className="text-base sm:text-lg font-extrabold text-[#F5F2EB] truncate flex items-center gap-2"
            >
              <Film className="w-5 h-5 text-[#D4A853] shrink-0" />
              <span>استوديو فيديو الريلز العمودي (9:16 لسناب وتيك توك)</span>
            </h3>
            <p className="text-xs text-[#9B968C] mt-0.5">
              تصدير محلي مجاني ($0) بالغلاف والموجة الصوتية والكلمات المتزامنة
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopRecordingCleanup();
              setIsRecording(false);
              onClose();
            }}
            aria-label="إغلاق استوديو الفيديو"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#242938] bg-[#141824] flex items-center justify-center text-[#C8C3B8] hover:text-[#F5F2EB] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Left/Top: Live 9:16 Vertical Canvas Preview */}
          <div className="md:col-span-5 flex flex-col items-center gap-2.5">
            <div className="w-full max-w-[270px] aspect-[9/16] rounded-2xl overflow-hidden border border-[#2B3144] bg-[#080A0F] shadow-xl">
              <canvas
                ref={canvasRef}
                width={CANVAS_W}
                height={CANVAS_H}
                className="w-full h-full block"
              />
            </div>
            <p className="text-[11px] text-[#8E93A2] tabular-nums">
              الدقة 720×1280 عمودي (9:16) · المدة المختارة: {formatSecShort(effectiveTargetDuration)}
            </p>
          </div>

          {/* Right/Bottom: Customization & Export Controls */}
          <div className="md:col-span-7 space-y-4 text-xs">
            {/* Theme Picker */}
            <div className="space-y-2">
              <label className="block font-bold text-[#E5DFD2]">الهوية البصرية للفيديو</label>
              <div className="grid grid-cols-3 gap-2">
                {REEL_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setThemeId(t.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                      themeId === t.id
                        ? 'border-[#D4A853] bg-[#1A160E] text-[#F5DFAA]'
                        : 'border-[#232838] bg-[#121622] text-[#C8C3B8] hover:border-[#D4A853]/50'
                    }`}
                  >
                    {t.labelAr}
                  </button>
                ))}
              </div>
            </div>

            {/* Clip Duration */}
            <div className="space-y-2">
              <label className="block font-bold text-[#E5DFD2]">مدة المقطع المصدّر</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {([
                  { val: 15 as ClipLengthOption, label: '15 ث (سناب)' },
                  { val: 30 as ClipLengthOption, label: '30 ث (تيك توك)' },
                  { val: 60 as ClipLengthOption, label: '60 ث (ريلز)' },
                  { val: 0 as ClipLengthOption, label: 'كامل الشيلة' },
                ]).map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setClipLength(opt.val)}
                    className={`min-h-[44px] px-2.5 py-2 rounded-xl border font-bold tabular-nums cursor-pointer disabled:opacity-50 ${
                      clipLength === opt.val
                        ? 'border-[#D4A853] bg-[#D4A853] text-[#0B0C10]'
                        : 'border-[#232838] bg-[#121622] text-[#D6D1C6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Dedication Line */}
            <div className="space-y-1.5">
              <label className="block font-bold text-[#E5DFD2]">
                سطر إهداء أو مناسبة أعلى الغلاف (اختياري)
              </label>
              <input
                type="text"
                disabled={isRecording}
                value={dedicationLine}
                onChange={(e) => setDedicationLine(e.target.value)}
                placeholder="مثلاً: إهداء خاص بمناسبة الزواج أو حفل التخرج"
                className="w-full min-h-[44px] rounded-xl border border-[#262B3A] bg-[#0B0D14] px-3.5 py-2 text-xs text-[#F5F2EB] focus:outline-none focus:border-[#D4A853]"
              />
            </div>

            {/* Visual Layer Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="min-h-[44px] rounded-xl border border-[#222737] bg-[#121622] px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isRecording}
                  checked={showLyrics}
                  onChange={(e) => setShowLyrics(e.target.checked)}
                  className="w-4 h-4 accent-[#D4A853] cursor-pointer"
                />
                <span className="font-semibold text-[#E5DFD2]">عرض الكلمات العربية متزامنة</span>
              </label>

              <label className="min-h-[44px] rounded-xl border border-[#222737] bg-[#121622] px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isRecording}
                  checked={showWaveform}
                  onChange={(e) => setShowWaveform(e.target.checked)}
                  className="w-4 h-4 accent-[#D4A853] cursor-pointer"
                />
                <span className="font-semibold text-[#E5DFD2]">إظهار الموجة الصوتية التفاعلية</span>
              </label>
            </div>

            {exportError && (
              <p className="rounded-xl border border-amber-500/35 bg-amber-950/25 px-3.5 py-2.5 text-amber-200 leading-relaxed">
                {exportError}
              </p>
            )}

            {/* Recording Progress */}
            {isRecording && (
              <div className="rounded-xl border border-[#D4A853]/45 bg-[#17140D] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[#F5DFAA] font-bold">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#D4A853]" />
                    <span>جارٍ تسجيل الفيديو مع الصوت والموجة الحية...</span>
                  </span>
                  <span className="font-mono tabular-nums">{recordProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#262218] overflow-hidden">
                  <div
                    className="h-full bg-[#D4A853] transition-all"
                    style={{ width: `${recordProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Ready Exported Video Actions */}
            {exportedVideoUrl && !isRecording && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-300 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>فيديو الريلز العمودي (9:16) جاهز للتحميل والمشاركة</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadExported}
                    className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D4A853] hover:bg-[#E4BC6A] text-[#0B0C10] font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>تحميل الفيديو ({exportedExt.toUpperCase()})</span>
                  </button>
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D4A853]/50 bg-[#1B170D] text-[#F5DFAA] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>مشاركة مباشرة</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Primary Record / Stop CTA */}
            <div className="pt-1">
              {!hasRealAudio ? (
                <div className="rounded-xl border border-[#282E40] bg-[#111521] p-3.5 flex items-start gap-2.5 text-[#C8C3B8]">
                  <Lock className="w-4 h-4 text-[#D4A853] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    يمكنك معاينة تصميم الريلز والهوية البصرية والكلمات أعلاه الآن، وسيتم تفعيل زر تسجيل وتحميل الفيديو تلقائياً فور إنتاج التسجيل الغنائي الحقيقي عبر Google Lyria 4.
                  </p>
                </div>
              ) : isRecording ? (
                <button
                  type="button"
                  onClick={() => stopRecordingCleanup()}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-red-500/45 bg-red-950/35 hover:bg-red-950/55 text-red-100 font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>إيقاف التسجيل وحفظ ما تم تسجيله</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartExport}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-[#E2B45A] to-[#D4973E] hover:from-[#ECC574] hover:to-[#E0A750] text-[#0B0C10] font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#D4A853]/15"
                >
                  <Film className="w-4 h-4" />
                  <span>
                    {exportedVideoUrl
                      ? 'إعادة تسجيل فيديو الريلز بالإعدادات الجديدة'
                      : `تسجيل وتصدير فيديو 9:16 (${formatSecShort(effectiveTargetDuration)})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
