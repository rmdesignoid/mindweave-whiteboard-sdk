import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Film, Globe, Loader2, RefreshCw, Search, Smile, Sparkles, X } from 'lucide-react';
import type { WhiteboardMediaServices } from '../types/whiteboard.js';
import type { CanvasThemePreset } from '../lib/canvasThemes.js';
import {
  sanitizeBoardUrl,
  WHITEBOARD_STICKERS,
  type StickerCategory,
} from '../lib/whiteboardStickers.js';

export interface OnlineStickerItem {
  iconId: string;
  prefix: string;
  name: string;
  label: string;
  svgUrl: string;
}

export interface OnlineGifItem {
  id: string;
  title: string;
  url: string;
  mediaUrl?: string;
  stillUrl: string;
  width: number;
  height: number;
  provider: 'tenor' | 'giphy' | 'klipy';
}

interface WhiteboardMediaPickerProps {
  themePreset: CanvasThemePreset;
  services?: WhiteboardMediaServices;
  onClose: () => void;
  onSelectLocalSticker: (stickerId: string) => void;
  onSelectOnlineSticker: (sticker: OnlineStickerItem) => void;
  onSelectGif: (gif: {
    giphyId?: string;
    url?: string;
    stillUrl?: string;
    mediaUrl?: string;
    title: string;
    width: number;
    height: number;
  }) => void;
}

type MediaTab = 'local' | 'animated' | 'online' | 'gifs';
type LocalStickerCategory = Exclude<StickerCategory, 'animated'> | 'all';
export type OnlineStickerCategory = 'all' | 'emoji' | 'workshop' | 'icons';

const ANIMATED_STICKERS = WHITEBOARD_STICKERS.filter((sticker) => sticker.category === 'animated');

const LOCAL_CATEGORIES: ReadonlyArray<{ id: LocalStickerCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'reactions', label: 'Reactions' },
  { id: 'planning', label: 'Planning' },
  { id: 'workshop', label: 'Workshop' },
  { id: 'pointers', label: 'Pointers' },
  { id: 'moods', label: 'Moods' },
];

const ONLINE_CATEGORIES: ReadonlyArray<{ id: OnlineStickerCategory; label: string }> = [
  { id: 'all', label: 'Featured' },
  { id: 'emoji', label: 'Emojis' },
  { id: 'workshop', label: 'Workshop' },
  { id: 'icons', label: 'Icons' },
];

function GifPickerCard({
  gif,
  themePreset,
  onPick,
}: {
  gif: OnlineGifItem;
  themePreset: CanvasThemePreset;
  onPick: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      type="button"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      onClick={onPick}
      title={gif.title}
      className={`group relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-xl border transition-colors hover:border-indigo-500/70 ${themePreset.subSurfaceClass}`}
    >
      <img
        src={hovered ? gif.url : gif.stillUrl || gif.url}
        alt={gif.title}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-[1.03]"
      />
    </button>
  );
}

export function WhiteboardMediaPicker({
  themePreset,
  services,
  onClose,
  onSelectLocalSticker,
  onSelectOnlineSticker,
  onSelectGif,
}: WhiteboardMediaPickerProps) {
  const [tab, setTab] = useState<MediaTab>('local');

  // Local stickers state
  const [localCategory, setLocalCategory] = useState<LocalStickerCategory>('all');
  const [localQuery, setLocalQuery] = useState('');

  // Online SVG stickers state (Iconify)
  const [onlineCategory, setOnlineCategory] = useState<OnlineStickerCategory>('all');
  const [onlineQuery, setOnlineQuery] = useState('');
  const [onlineItems, setOnlineItems] = useState<OnlineStickerItem[]>([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineReloadNonce, setOnlineReloadNonce] = useState(0);

  // GIF search state (GIPHY / KLIPY / Tenor proxy + direct URL)
  const [gifQuery, setGifQuery] = useState('');
  const [gifItems, setGifItems] = useState<OnlineGifItem[]>([]);
  const [gifProvider, setGifProvider] = useState<'tenor' | 'giphy' | 'klipy' | null>(null);
  const [gifNextPos, setGifNextPos] = useState<string | null>(null);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifLoadingMore, setGifLoadingMore] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);
  const [gifReloadNonce, setGifReloadNonce] = useState(0);
  const [directGifUrl, setDirectGifUrl] = useState('');
  const [directGifError, setDirectGifError] = useState<string | null>(null);

  const searchStickers = services?.searchStickers;
  const giphy = services?.giphy;
  const searchGifs = giphy?.search ?? services?.searchGifs;
  const moreRequestRef = useRef<AbortController | null>(null);

  const filteredLocalStickers = useMemo(() => {
    const q = localQuery.trim().toLowerCase();
    return WHITEBOARD_STICKERS.filter((s) => {
      if (s.category === 'animated' || (localCategory !== 'all' && s.category !== localCategory)) return false;
      if (!q) return true;
      return s.label.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
    });
  }, [localCategory, localQuery]);
  const visibleLocalStickers = tab === 'animated' ? ANIMATED_STICKERS : filteredLocalStickers;

  // Fetch online SVG stickers when Online tab is active
  useEffect(() => {
    if (tab !== 'online' || !searchStickers) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setOnlineLoading(true);
      setOnlineError(null);
      try {
        const results = await searchStickers(onlineQuery.trim(), onlineCategory, controller.signal);
        if (!controller.signal.aborted) setOnlineItems(results);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setOnlineError('Could not load online stickers. Check your connection and try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setOnlineLoading(false);
        }
      }
    }, onlineQuery.trim() ? 260 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [tab, onlineQuery, onlineCategory, onlineReloadNonce, searchStickers]);

  // Fetch online GIFs when GIFs tab is active
  useEffect(() => {
    setGifLoadingMore(false);
    setGifNextPos(null);
    setGifItems([]);
    if (tab !== 'gifs' || !searchGifs) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setGifLoading(true);
      setGifError(null);
      try {
        const results = await searchGifs(giphy ? gifQuery : gifQuery.trim(), null, controller.signal);
        if (controller.signal.aborted) return;
        setGifProvider(results.provider ?? null);
        setGifItems(results.items);
        setGifNextPos(results.nextPos ?? null);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setGifError('Could not search GIFs right now. Try again or paste a direct GIF link.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setGifLoading(false);
        }
      }
    }, gifQuery.trim() ? 320 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
      moreRequestRef.current?.abort();
      moreRequestRef.current = null;
    };
  }, [tab, gifQuery, gifReloadNonce, searchGifs, giphy]);

  const handleLoadMoreGifs = async () => {
    if (!searchGifs || !gifNextPos || moreRequestRef.current) return;
    const request = new AbortController();
    moreRequestRef.current = request;
    setGifLoadingMore(true);
    try {
      const data = await searchGifs(giphy ? gifQuery : gifQuery.trim(), gifNextPos, request.signal);
      if (request.signal.aborted) return;
      const incoming = data.items;
      setGifItems((prev) => {
        const seen = new Set(prev.map((g) => g.id));
        const merged = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
      setGifNextPos(data.nextPos ?? null);
    } catch {
      if (!request.signal.aborted) setGifError('Could not load more GIFs.');
    } finally {
      if (moreRequestRef.current === request) {
        moreRequestRef.current = null;
        setGifLoadingMore(false);
      }
    }
  };

  const handleAddDirectGif = (e: FormEvent) => {
    e.preventDefault();
    setDirectGifError(null);
    const safeUrl = sanitizeBoardUrl(directGifUrl);
    if (!safeUrl) {
      setDirectGifError('Please enter a valid http:// or https:// GIF URL.');
      return;
    }
    onSelectGif({
      url: safeUrl,
      title: 'GIF',
      width: 260,
      height: 200,
    });
    setDirectGifUrl('');
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold">Stickers &amp; GIFs</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close stickers and GIFs"
          className={`cursor-pointer rounded-md p-1 transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
        >
          <X className="size-4" />
        </button>
      </div>

      <div className={`flex flex-wrap gap-1 rounded-xl border p-1 ${themePreset.subSurfaceClass}`}>
        <button
          type="button"
          onClick={() => setTab('local')}
          aria-pressed={tab === 'local'}
          className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
            tab === 'local'
              ? themePreset.activeClass
              : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
          }`}
        >
          <Smile className="size-3.5 shrink-0" />
          <span>Stickers</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('animated')}
          aria-pressed={tab === 'animated'}
          className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
            tab === 'animated' ? themePreset.activeClass : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
          }`}
        >
          <Sparkles className="size-3.5 shrink-0" />
          <span>Animated</span>
        </button>
        {searchStickers && (
          <button
            type="button"
            onClick={() => setTab('online')}
            aria-pressed={tab === 'online'}
            className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              tab === 'online'
                ? themePreset.activeClass
                : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
            }`}
          >
            <Globe className="size-3.5 shrink-0" />
            <span>Online</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('gifs')}
          aria-pressed={tab === 'gifs'}
          className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
            tab === 'gifs'
              ? themePreset.activeClass
              : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
          }`}
        >
          <Film className="size-3.5 shrink-0" />
          <span>GIFs</span>
        </button>
      </div>

      {(tab === 'local' || tab === 'animated') && (
        <div className="space-y-2.5">
          {tab === 'local' && (
            <>
              <div className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 ${themePreset.inputClass}`}>
                <Search className={`size-3.5 shrink-0 ${themePreset.mutedTextClass}`} />
                <input
                  type="text"
                  value={localQuery}
                  onChange={(e) => setLocalQuery(e.target.value)}
                  placeholder="Filter stickers…"
                  className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none select-text"
                />
                {localQuery && (
                  <button
                    type="button"
                    onClick={() => setLocalQuery('')}
                    className={`cursor-pointer ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {LOCAL_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setLocalCategory(cat.id)}
                    className={`shrink-0 cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      localCategory === cat.id
                        ? themePreset.activeClass
                        : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

            </>
          )}

          {visibleLocalStickers.length === 0 ? (
            <p className={`py-8 text-center text-xs ${themePreset.mutedTextClass}`}>
              No stickers match “{localQuery}”.
            </p>
          ) : (
            <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto p-0.5">
              {visibleLocalStickers.map((sticker) => (
                <button
                  key={sticker.id}
                  type="button"
                  onClick={() => onSelectLocalSticker(sticker.id)}
                  className={`group flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2.5 transition-colors hover:border-indigo-500/60 ${themePreset.subSurfaceClass} ${themePreset.hoverClass}`}
                >
                  <div className="flex h-11 w-full items-center justify-center transition-transform duration-150 group-hover:scale-110">
                    {sticker.render()}
                  </div>
                  <span className={`w-full truncate text-center text-[10px] font-medium ${themePreset.mutedTextClass}`}>
                    {sticker.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ONLINE VECTOR SVG STICKERS (ICONIFY — ZERO API KEY) */}
      {tab === 'online' && (
        <div className="space-y-2.5">
          <div className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 ${themePreset.inputClass}`}>
            <Search className={`size-3.5 shrink-0 ${themePreset.mutedTextClass}`} />
            <input
              type="text"
              autoFocus
              value={onlineQuery}
              onChange={(e) => setOnlineQuery(e.target.value)}
              placeholder="Search emojis, arrows, icons (e.g. rocket, star)…"
              className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none select-text"
            />
            {onlineQuery && (
              <button
                type="button"
                onClick={() => setOnlineQuery('')}
                className={`cursor-pointer ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
              >
                <X className="size-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            {ONLINE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setOnlineCategory(cat.id)}
                className={`flex-1 cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  onlineCategory === cat.id
                    ? themePreset.activeClass
                    : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {onlineLoading ? (
            <div className="grid max-h-64 grid-cols-4 gap-2 p-0.5">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-16 animate-pulse rounded-xl border ${themePreset.subSurfaceClass}`}
                />
              ))}
            </div>
          ) : onlineError ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <p className="text-xs text-rose-500">{onlineError}</p>
              <button
                type="button"
                onClick={() => setOnlineReloadNonce((n) => n + 1)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${themePreset.subSurfaceClass} ${themePreset.hoverClass}`}
              >
                <RefreshCw className="size-3" />
                <span>Retry</span>
              </button>
            </div>
          ) : onlineItems.length === 0 ? (
            <p className={`py-8 text-center text-xs ${themePreset.mutedTextClass}`}>
              No vector stickers found for “{onlineQuery}”. Try English keywords like “rocket” or “chart”.
            </p>
          ) : (
            <div className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto p-0.5">
              {onlineItems.map((item) => (
                <button
                  key={item.iconId}
                  type="button"
                  onClick={() => onSelectOnlineSticker(item)}
                  title={item.label}
                  className={`group flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border p-2 transition-colors hover:border-indigo-500/60 ${themePreset.subSurfaceClass} ${themePreset.hoverClass}`}
                >
                  <img
                    src={item.svgUrl}
                    alt={item.label}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="size-9 object-contain transition-transform duration-150 group-hover:scale-110"
                  />
                  <span className={`w-full truncate text-center text-[9px] font-medium ${themePreset.mutedTextClass}`}>
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GIFS (TENOR / GIPHY PROXY + DIRECT LINK) */}
      {tab === 'gifs' && (
        <div className="space-y-2.5">
          {searchGifs && (
            <div className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 ${themePreset.inputClass}`}>
              <Search className={`size-3.5 shrink-0 ${themePreset.mutedTextClass}`} />
              <input
                type="text"
                autoFocus
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                placeholder="Search GIFs (hover to preview)…"
                className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none select-text"
              />
              {gifQuery && (
                <button
                  type="button"
                  onClick={() => setGifQuery('')}
                  className={`cursor-pointer ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          )}

          {!searchGifs ? null : gifLoading ? (
            <div className="grid max-h-56 grid-cols-3 gap-2 p-0.5">
              {Array.from({ length: 9 }).map((_, i) => (
                <div
                  key={i}
                  className={`aspect-[4/3] animate-pulse rounded-xl border ${themePreset.subSurfaceClass}`}
                />
              ))}
            </div>
          ) : gifError ? (
            <div className="flex flex-col items-center gap-2 py-5 text-center">
              <p className="text-xs text-rose-500">{gifError}</p>
              <button
                type="button"
                onClick={() => setGifReloadNonce((n) => n + 1)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${themePreset.subSurfaceClass} ${themePreset.hoverClass}`}
              >
                <RefreshCw className="size-3" />
                <span>Retry</span>
              </button>
            </div>
          ) : gifItems.length === 0 ? (
            <p className={`py-6 text-center text-xs ${themePreset.mutedTextClass}`}>
              No GIFs found for “{gifQuery}”.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="grid max-h-56 grid-cols-3 gap-2 overflow-y-auto p-0.5">
                {gifItems.map((gif) => (
                  <GifPickerCard
                    key={gif.id}
                    gif={gif}
                    themePreset={themePreset}
                    onPick={() => {
                      const ratio = gif.height > 0 ? gif.width / gif.height : 4 / 3;
                      const targetW = 240;
                      const targetH = Math.max(110, Math.min(320, Math.round(targetW / ratio)));
                      onSelectGif({
                        ...(giphy
                          ? { giphyId: gif.id }
                          : { url: gif.url, stillUrl: gif.stillUrl, mediaUrl: gif.mediaUrl }),
                        title: gif.title,
                        width: targetW,
                        height: targetH,
                      });
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className={themePreset.mutedTextClass}>
                  {gifProvider === 'giphy'
                    ? 'Powered by GIPHY · Hover to preview'
                    : gifProvider === 'klipy'
                    ? 'Powered by KLIPY · Hover to preview'
                    : gifProvider === 'tenor'
                    ? 'Powered by Tenor · Hover to preview'
                    : 'Hover to preview'}
                </span>
                {gifNextPos && (
                  <button
                    type="button"
                    disabled={gifLoadingMore}
                    onClick={() => void handleLoadMoreGifs()}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 font-semibold transition-colors disabled:opacity-50 ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                  >
                    {gifLoadingMore && <Loader2 className="size-3 animate-spin" />}
                    <span>Load more</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {giphy && (
            <img src={giphy.attributionImageUrl} alt="Powered by GIPHY" className="h-5 w-auto object-contain" />
          )}

          {/* Direct GIF / WebP URL Insertion (always available) */}
          <div className={`border-t pt-2.5 ${themePreset.borderClass}`}>
            <form onSubmit={handleAddDirectGif} className="flex gap-1.5">
              <input
                type="text"
                value={directGifUrl}
                onChange={(e) => setDirectGifUrl(e.target.value)}
                placeholder="Paste direct .gif or .webp URL…"
                className={`min-w-0 flex-1 rounded-xl border px-2.5 py-1.5 text-xs focus:outline-none select-text ${themePreset.inputClass}`}
              />
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 whitespace-nowrap"
              >
                Add GIF
              </button>
            </form>
            {directGifError && (
              <p className="mt-1 text-[11px] text-rose-500">{directGifError}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
