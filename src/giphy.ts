import type { OnlineGifItem } from './components/WhiteboardMediaPicker.js';
import type { WhiteboardGiphyService } from './types/whiteboard.js';

export interface GiphyOptions {
  apiKey: string;
  attributionImageUrl: string;
  rating?: 'g' | 'pg' | 'pg-13' | 'r';
}

interface Rendition {
  url?: string;
  mp4?: string;
  width?: string;
  height?: string;
}

interface GiphyGif {
  id: string;
  title?: string;
  images?: Record<string, Rendition | undefined>;
}

function httpsUrl(value?: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    return new URL(value).protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}

function toGif(row: GiphyGif, preview: boolean): OnlineGifItem | null {
  const animated = preview
    ? row.images?.fixed_width_small ?? row.images?.fixed_width ?? row.images?.original
    : row.images?.downsized_medium ?? row.images?.fixed_width ?? row.images?.original;
  const still = preview
    ? row.images?.fixed_width_small_still ?? row.images?.fixed_width_still
    : row.images?.original_still ?? row.images?.fixed_width_still;
  const url = httpsUrl(animated?.url) ?? httpsUrl(row.images?.original?.url);
  if (!row.id || !url) return null;
  return {
    id: row.id,
    title: row.title || 'GIF',
    url,
    stillUrl: httpsUrl(still?.url) ?? '',
    mediaUrl: httpsUrl(animated?.mp4),
    width: Number(animated?.width) || 240,
    height: Number(animated?.height) || 180,
    provider: 'giphy',
  };
}

export function createGiphyMedia({
  apiKey,
  attributionImageUrl,
  rating = 'g',
}: GiphyOptions): WhiteboardGiphyService {
  const key = apiKey.trim();
  if (!key || !attributionImageUrl.trim()) {
    throw new Error('GIPHY requires a Web API key and an approved attribution image.');
  }

  async function request(path: string, params: URLSearchParams, signal: AbortSignal) {
    params.set('api_key', key);
    let response: Response;
    try {
      response = await fetch(`https://api.giphy.com/v1/gifs/${path}?${params}`, {
        signal,
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
    } catch {
      signal.throwIfAborted();
      throw new Error('Could not reach GIPHY.');
    }
    if (!response.ok) throw new Error(`GIPHY returned HTTP ${response.status}.`);
    return response;
  }

  return {
    attributionImageUrl,
    async search(query, cursor, signal) {
      const offset = cursor === null ? 0 : Number(cursor);
      if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Invalid GIPHY cursor.');
      const hasQuery = Boolean(query.trim());
      const params = new URLSearchParams({ rating, limit: '18', offset: String(offset) });
      if (hasQuery) params.set('q', query);
      const response = await request(hasQuery ? 'search' : 'trending', params, signal);
      const payload = await response.json() as {
        data: GiphyGif[];
        pagination: { count: number; total_count: number };
      };
      const { count, total_count: totalCount } = payload.pagination;
      const items = payload.data.flatMap(row => {
        const gif = toGif(row, true);
        return gif ? [gif] : [];
      });
      const nextOffset = offset + count;
      return { items, provider: 'giphy', nextPos: count > 0 && nextOffset < totalCount ? String(nextOffset) : null };
    },
    async resolve(id, signal) {
      if (!/^[a-zA-Z0-9_-]+$/.test(id)) return null;
      const response = await request(encodeURIComponent(id), new URLSearchParams(), signal);
      const { data } = await response.json() as { data: GiphyGif };
      return toGif(data, false);
    },
  };
}
