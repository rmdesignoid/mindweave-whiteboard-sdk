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

const MULTICOLOR_ICONIFY_PREFIXES = new Set([
  'twemoji',
  'noto',
  'noto-v1',
  'fluent-emoji',
  'fluent-emoji-flat',
  'openmoji',
  'emojione',
  'emojione-v1',
  'fxemoji',
  'streamline-emojis',
  'flat-color-icons',
  'logos',
  'vscode-icons',
  'skill-icons',
  'circle-flags',
  'flag',
]);

const SAFE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{3,8}$/;

export function isMulticolorIconifyId(raw: string | null | undefined): boolean {
  const safeId = sanitizeIconifyIconId(raw);
  if (!safeId) return false;
  const [prefix] = safeId.split(':');
  return MULTICOLOR_ICONIFY_PREFIXES.has(prefix);
}

export function getIconifySvgUrl(
  iconId: string | null | undefined,
  colorHex?: string | null
): string | null {
  const safeId = sanitizeIconifyIconId(iconId);
  if (!safeId) return null;
  const [prefix, name] = safeId.split(':');
  const base = `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`;
  if (
    colorHex &&
    SAFE_HEX_COLOR_REGEX.test(colorHex) &&
    !MULTICOLOR_ICONIFY_PREFIXES.has(prefix)
  ) {
    return `${base}?color=${encodeURIComponent(colorHex)}`;
  }
  return base;
}

