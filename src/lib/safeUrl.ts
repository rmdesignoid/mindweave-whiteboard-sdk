const SAFE_IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const SAFE_YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const SAFE_ICONIFY_ID_REGEX = /^[a-z0-9-]{2,32}:[a-z0-9-]{1,64}$/;

/**
 * Validates that a URL uses an explicit http:// or https:// protocol before rendering in href/src.
 */
export function sanitizeHttpUrl(raw: string | null | undefined, maxLength = 1000): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates that an image src is either a safe http(s) URL or a bounded raster data:image URL.
 */
export function sanitizeImageUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 250_000 && SAFE_IMAGE_DATA_URL_REGEX.test(trimmed)) {
    return trimmed;
  }
  return sanitizeHttpUrl(trimmed, 1000);
}

/**
 * Ensures YouTube video IDs match the strict 11-character alphanumeric/dash/underscore format.
 */
export function sanitizeYouTubeVideoId(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return SAFE_YOUTUBE_ID_REGEX.test(trimmed) ? trimmed : null;
}

/**
 * Validates an Iconify icon identifier ("prefix:name") and builds a safe Iconify SVG image URL.
 */
export function sanitizeIconifyIconId(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  return SAFE_ICONIFY_ID_REGEX.test(trimmed) ? trimmed : null;
}

export function getIconifySvgUrl(iconId: string | null | undefined): string | null {
  const safeId = sanitizeIconifyIconId(iconId);
  if (!safeId) return null;
  const [prefix, name] = safeId.split(':');
  return `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`;
}
