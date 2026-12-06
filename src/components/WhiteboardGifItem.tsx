import { useEffect, useRef, useState } from 'react';
import { Film, Pause, Play } from 'lucide-react';
import type { CanvasThemePreset } from '../lib/canvasThemes.js';
import { sanitizeHttpUrl } from '../lib/safeUrl.js';
import type { OnlineGifItem } from './WhiteboardMediaPicker.js';
import type { WhiteboardGiphyService, WhiteboardItemRecord } from '../types/whiteboard.js';

interface WhiteboardGifItemProps {
  item: WhiteboardItemRecord;
  giphy?: WhiteboardGiphyService;
  isVisibleInViewport: boolean;
  isCanvasTransforming: boolean;
  isWithinActiveBudget: boolean;
  isSelected: boolean;
  canEdit: boolean;
  themePreset: CanvasThemePreset;
  onToggleManualPause: () => void;
}

/**
 * High-performance animated GIF / MP4 canvas renderer.
 * - Prefers hardware-accelerated muted <video> (Tenor/Giphy MP4 renditions) whenever available.
 * - Automatically pauses off-screen, during pan/zoom/drag, on tab hide, or over active animation cap.
 * - Falls back smoothly to a static still frame (or captured first frame) for plain GIF URLs.
 */
export function WhiteboardGifItem({
  item,
  giphy,
  isVisibleInViewport,
  isCanvasTransforming,
  isWithinActiveBudget,
  isSelected,
  canEdit,
  themePreset,
  onToggleManualPause,
}: WhiteboardGifItemProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [tabHidden, setTabHidden] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [videoFailed, setVideoFailed] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [capturedPoster, setCapturedPoster] = useState<string | null>(null);

  const [giphyResult, setGiphyResult] = useState<OnlineGifItem | null>(null);
  const giphyId = item.giphyId;
  const resolveGiphy = giphy?.resolve;

  useEffect(() => {
    if (!giphyId || !resolveGiphy || !isVisibleInViewport) return;
    const request = new AbortController();
    setGiphyResult(null);
    resolveGiphy(giphyId, request.signal).then(
      result => { if (!request.signal.aborted) setGiphyResult(result); },
      () => { if (!request.signal.aborted) setGiphyResult(null); }
    );
    return () => request.abort();
  }, [giphyId, resolveGiphy, isVisibleInViewport]);

  const providerMedia = giphyResult?.id === giphyId && isVisibleInViewport && resolveGiphy
    ? giphyResult
    : null;
  const safeGifUrl = giphyId ? providerMedia?.url : sanitizeHttpUrl(item.url);
  const safeStillUrl = giphyId ? providerMedia?.stillUrl : sanitizeHttpUrl(item.stillUrl) || capturedPoster;
  const safeMediaUrl = !videoFailed
    ? giphyId ? providerMedia?.mediaUrl : sanitizeHttpUrl(item.mediaUrl)
    : null;

  // Listen for tab visibility & prefers-reduced-motion changes
  useEffect(() => {
    const onVisChange = () => setTabHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisChange);

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onMotionChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      mq.removeEventListener('change', onMotionChange);
    };
  }, []);

  // Reset error states if media URL changes
  useEffect(() => {
    setVideoFailed(false);
    setImgFailed(false);
  }, [safeGifUrl, providerMedia?.mediaUrl, item.mediaUrl]);

  // Determine whether this GIF should actively animate right now
  const manuallyPaused = Boolean(item.paused);
  const reducedMotionBlock = prefersReducedMotion && item.paused !== false;
  const shouldPlay =
    isVisibleInViewport &&
    !isCanvasTransforming &&
    isWithinActiveBudget &&
    !tabHidden &&
    !manuallyPaused &&
    !reducedMotionBlock;

  // Imperatively control GPU-decoded <video> playback with zero flicker
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !safeMediaUrl) return;
    if (shouldPlay) {
      const p = vid.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Autoplay restriction fallback — stays cleanly on poster/frame
        });
      }
    } else if (!vid.paused) {
      vid.pause();
    }
  }, [shouldPlay, safeMediaUrl]);

  const handleGifImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (giphyId || item.stillUrl || capturedPoster) return;
    const img = e.currentTarget;
    if (!img.naturalWidth || !img.naturalHeight) return;
    try {
      const c = document.createElement('canvas');
      c.width = Math.min(320, img.naturalWidth);
      c.height = Math.round((c.width / img.naturalWidth) * img.naturalHeight);
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, c.width, c.height);
        setCapturedPoster(c.toDataURL('image/jpeg', 0.72));
      }
    } catch {
      // Cross-origin image without CORS headers — safe to skip poster extraction
    }
  };

  const displayImgSrc = shouldPlay ? safeGifUrl : safeStillUrl || safeGifUrl;

  return (
    <div
      className={`group/gif relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border ${themePreset.cardSurfaceClass}`}
    >
      {safeMediaUrl ? (
        <video
          ref={videoRef}
          src={safeMediaUrl}
          poster={safeStillUrl || undefined}
          muted
          loop
          playsInline
          preload={isVisibleInViewport ? 'metadata' : 'none'}
          onError={() => setVideoFailed(true)}
          className="pointer-events-none h-full w-full select-none object-cover"
        />
      ) : displayImgSrc && !imgFailed ? (
        <img
          src={displayImgSrc}
          alt={item.title || 'Board GIF'}
          draggable={false}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleGifImgLoad}
          onError={() => setImgFailed(true)}
          className="pointer-events-none h-full w-full select-none object-cover"
        />
      ) : (
        <div
          className={`flex h-full w-full flex-col items-center justify-center gap-1.5 p-3 text-center ${themePreset.mutedTextClass}`}
        >
          <Film className="size-5 opacity-55" />
          <span className="text-[11px] font-medium">GIF unavailable</span>
        </div>
      )}

      {giphyId && giphy && providerMedia && (
        <img
          src={giphy.attributionImageUrl}
          alt="Powered by GIPHY"
          className="pointer-events-none absolute bottom-2 left-2 h-4 max-w-[calc(100%-3rem)] object-contain"
        />
      )}

      {/* Quiet Corner Play/Pause Toggle on hover, selection, or when manually paused */}
      {canEdit && (safeMediaUrl || safeGifUrl) && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleManualPause();
          }}
          title={manuallyPaused ? 'Play GIF' : 'Pause GIF'}
          aria-label={manuallyPaused ? 'Play GIF' : 'Pause GIF'}
          className={`absolute bottom-2 right-2 z-10 grid size-7 cursor-pointer place-items-center rounded-lg bg-slate-950/75 text-white shadow-sm backdrop-blur-sm transition-opacity hover:bg-slate-950 ${
            manuallyPaused || isSelected
              ? 'opacity-100'
              : 'opacity-0 group-hover/gif:opacity-100'
          }`}
        >
          {manuallyPaused || !shouldPlay ? (
            <Play className="size-3.5 fill-current" />
          ) : (
            <Pause className="size-3.5" />
          )}
        </button>
      )}
    </div>
  );
}
