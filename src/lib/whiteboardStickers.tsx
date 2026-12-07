import type { ReactNode } from 'react';
import type { WhiteboardItemRecord } from '../types/whiteboard.js';
import { createId } from './createId.js';

export type StickerCategory = 'reactions' | 'planning' | 'workshop' | 'pointers' | 'moods' | 'animated';

export interface WhiteboardStickerDef {
  id: string;
  label: string;
  category: StickerCategory;
  defaultWidth: number;
  defaultHeight: number;
  render: () => ReactNode;
}

export const STICKY_NOTE_COLORS = [
  { id: 'sunbeam', label: 'Sunbeam', bg: '#fef08a', border: '#eab308', text: '#422006' },
  { id: 'mint', label: 'Mint', bg: '#bbf7d0', border: '#22c55e', text: '#052e16' },
  { id: 'sky', label: 'Sky', bg: '#bae6fd', border: '#0ea5e9', text: '#082f49' },
  { id: 'rose', label: 'Rose', bg: '#fecdd3', border: '#f43f5e', text: '#4c0519' },
  { id: 'lavender', label: 'Lavender', bg: '#ddd6fe', border: '#8b5cf6', text: '#2e1065' },
  { id: 'peach', label: 'Peach', bg: '#fed7aa', border: '#f97316', text: '#431407' },
] as const;

export function getStickyPalette(hex?: string) {
  return (
    STICKY_NOTE_COLORS.find((c) => c.bg.toLowerCase() === (hex || '').toLowerCase()) ||
    STICKY_NOTE_COLORS[0]
  );
}

/**
 * Strictly parses a user-supplied YouTube URL and extracts a valid 11-char video ID.
 */
export function extractYouTubeVideoId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Direct 11-character ID fallback
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;

      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')
      ) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Normalizes and strictly validates an external HTTP(S) URL for embedded browser cards or images.
 */
export function sanitizeBoardUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString().slice(0, 1000);
  } catch {
    return null;
  }
}

export function getHostnameLabel(rawUrl?: string): string {
  if (!rawUrl) return 'link';
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl;
  }
}

export function getFaviconFallbackUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  try {
    const host = new URL(rawUrl).hostname;
    if (!host) return undefined;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
  } catch {
    return undefined;
  }
}

/**
 * Compresses an uploaded image file to a crisp, Firestore-safe WebP/JPEG data URL (<= ~180 KB).
 */
export function compressImageFileToDataUrl(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) {
      reject(new Error('Please choose a PNG, JPG, WebP, or GIF image.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 960;
        let w = img.naturalWidth || 480;
        let h = img.naturalHeight || 360;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.84;
        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        while (dataUrl.length > 220_000 && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 245_000) {
          reject(new Error('Image is still too large after compression. Try a smaller image.'));
          return;
        }
        resolve({ dataUrl, width: w, height: h });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export const WHITEBOARD_STICKERS: readonly WhiteboardStickerDef[] = [
  {
    id: 'animated-sparkle',
    label: 'Animated sparkle',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#ede9fe" />
        <g className="mw-whiteboard-sticker-sparkle">
          <path d="M32 10 37 26 53 32 37 38 32 54 26 38 10 32 26 26Z" fill="#7c3aed" />
          <circle cx="49" cy="15" r="3" fill="#a78bfa" />
        </g>
      </svg>
    ),
  },
  {
    id: 'animated-heart',
    label: 'Beating heart',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#ffe4e6" />
        <path className="mw-whiteboard-sticker-heart" fill="#e11d48"
          d="M32 49C19 41 15 35 15 28a10 10 0 0 1 17-7 10 10 0 0 1 17 7c0 7-4 13-17 21Z" />
      </svg>
    ),
  },
  {
    id: 'animated-rocket',
    label: 'Rocket launch',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#e0f2fe" />
        <g className="mw-whiteboard-sticker-rocket">
          <path d="M23 45c-4 1-7 4-8 7 3-1 6-4 7-8Z" fill="#f97316" className="mw-whiteboard-sticker-flame-flicker" />
          <path d="M25 43c-2 .5-4 2-4.5 4 2-.5 3.5-2 4-4Z" fill="#facc15" />
          <path d="M46 18c-8 0-16 4-21 11l-7 2 5 5 5 5 2-7c7-5 11-13 11-21 0-1.5 1-3 2-4 1.5-.8 3-1 3-1Z" fill="#2563eb" />
          <path d="M45 19c-6 0-12 3-17 9l7 7c6-5 9-11 10-16Z" fill="#3b82f6" />
          <circle cx="36" cy="28" r="3.5" fill="#e0f2fe" stroke="#1d4ed8" strokeWidth="1.8" />
        </g>
      </svg>
    ),
  },
  {
    id: 'animated-flame',
    label: 'Living flame',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#ffedd5" />
        <g className="mw-whiteboard-sticker-flame-flicker">
          <path
            d="M34 13c2 8 12 12 12 23a14 14 0 0 1-28 0c0-6 3-11 7-14 0 4 2 6 4 7-1-6 1-12 5-16Z"
            fill="#f97316"
          />
          <path
            d="M32 29c3 4 6 6.5 6 11a6.5 6.5 0 0 1-13 0c0-3.5 1.8-6 4-8 0 2 1 3 2 3.5-.3-2.5.1-4.6 1-6.5Z"
            fill="#fde047"
          />
        </g>
      </svg>
    ),
  },
  {
    id: 'animated-bulb',
    label: 'Bright idea',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#fef3c7" />
        <g className="mw-whiteboard-sticker-rays" stroke="#f59e0b" strokeWidth="2.4" strokeLinecap="round">
          <line x1="32" y1="9" x2="32" y2="13" />
          <line x1="15" y1="16" x2="18" y2="19" />
          <line x1="49" y1="16" x2="46" y2="19" />
          <line x1="11" y1="31" x2="15" y2="31" />
          <line x1="53" y1="31" x2="49" y2="31" />
        </g>
        <path
          d="M32 17c-7.5 0-12.5 5.2-12.5 12 0 4.5 2.5 7.7 5 10.5 1 1.2 1.5 2.4 1.5 3.8h12c0-1.4.5-2.6 1.5-3.8 2.5-2.8 5-6 5-10.5 0-6.8-5-12-12.5-12Z"
          fill="#fbbf24"
          stroke="#d97706"
          strokeWidth="2"
        />
        <path d="M26 27c.5-3 2.7-4.8 5.8-5" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="26" y="45" width="12" height="3.8" rx="1.9" fill="#64748b" />
        <rect x="28" y="50" width="8" height="3" rx="1.5" fill="#475569" />
      </svg>
    ),
  },
  {
    id: 'animated-bell',
    label: 'Ring alert',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#fef9c3" />
        <g className="mw-whiteboard-sticker-bell">
          <path
            d="M32 15a11 11 0 0 0-11 11v7.5l-3.5 5a1.5 1.5 0 0 0 1.2 2.4h26.6a1.5 1.5 0 0 0 1.2-2.4l-3.5-5V26a11 11 0 0 0-11-11Z"
            fill="#eab308"
            stroke="#ca8a04"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M27.5 43.5a4.8 4.8 0 0 0 9 0" fill="none" stroke="#a16207" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="44" cy="20" r="4.5" fill="#ef4444" stroke="#ffffff" strokeWidth="1.8" />
        </g>
      </svg>
    ),
  },
  {
    id: 'animated-check',
    label: 'Done pulse',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#d1fae5" />
        <circle cx="32" cy="32" r="20" fill="none" stroke="#34d399" strokeWidth="2.5" className="mw-whiteboard-sticker-ring-pulse" />
        <circle cx="32" cy="32" r="18" fill="#10b981" />
        <path
          d="M23 32.5 29.5 39 42 25.5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="mw-whiteboard-sticker-check-pop"
        />
      </svg>
    ),
  },
  {
    id: 'animated-star',
    label: 'Shining star',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#fef3c7" />
        <g className="mw-whiteboard-sticker-float">
          <path
            d="M32 13 37.3 24.4 50 26 40.6 34.8 43.1 47.4 32 41.2 20.9 47.4 23.4 34.8 14 26 26.7 24.4Z"
            fill="#f59e0b"
            stroke="#d97706"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M32 19 35 26 42 27 36.8 31.8 38.2 38.8 32 35.4Z" fill="#fde047" opacity="0.7" />
        </g>
        <circle cx="49" cy="17" r="2.5" fill="#fbbf24" className="mw-whiteboard-sticker-rays" />
        <circle cx="15" cy="45" r="2" fill="#f59e0b" className="mw-whiteboard-sticker-rays" />
      </svg>
    ),
  },
  {
    id: 'animated-sync',
    label: 'Orbit sync',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#e0e7ff" />
        <g className="mw-whiteboard-sticker-spin" fill="none" stroke="#4f46e5" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M46 28a15 15 0 0 0-26.2-6.5" />
          <path d="M18 16v7h7" />
          <path d="M18 36a15 15 0 0 0 26.2 6.5" />
          <path d="M46 48v-7h-7" />
        </g>
      </svg>
    ),
  },
  {
    id: 'animated-target',
    label: 'Bullseye',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#ffe4e6" />
        <circle cx="32" cy="32" r="20" fill="#fb7185" className="mw-whiteboard-sticker-ring-pulse" />
        <circle cx="32" cy="32" r="14" fill="#ffffff" />
        <circle cx="32" cy="32" r="8.5" fill="#e11d48" />
        <circle cx="32" cy="32" r="3.5" fill="#ffffff" />
      </svg>
    ),
  },
  {
    id: 'animated-wave',
    label: 'Sound wave',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#cffafe" />
        <rect x="16" y="25" width="4.5" height="14" rx="2.25" fill="#0891b2" className="mw-whiteboard-sticker-bar mw-whiteboard-sticker-bar-1" />
        <rect x="23" y="19" width="4.5" height="26" rx="2.25" fill="#06b6d4" className="mw-whiteboard-sticker-bar mw-whiteboard-sticker-bar-2" />
        <rect x="30" y="15" width="4.5" height="34" rx="2.25" fill="#0e7490" className="mw-whiteboard-sticker-bar mw-whiteboard-sticker-bar-3" />
        <rect x="37" y="20" width="4.5" height="24" rx="2.25" fill="#06b6d4" className="mw-whiteboard-sticker-bar mw-whiteboard-sticker-bar-4" />
        <rect x="44" y="26" width="4.5" height="12" rx="2.25" fill="#0891b2" className="mw-whiteboard-sticker-bar mw-whiteboard-sticker-bar-5" />
      </svg>
    ),
  },
  {
    id: 'animated-party',
    label: 'Party burst',
    category: 'animated',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="#f3e8ff" />
        <path d="M18 46 26 24 40 38Z" fill="#9333ea" stroke="#7e22ce" strokeWidth="2" strokeLinejoin="round" />
        <path d="M23 33 31 41" stroke="#e9d5ff" strokeWidth="2.5" strokeLinecap="round" />
        <g className="mw-whiteboard-sticker-confetti">
          <circle cx="42" cy="18" r="3" fill="#f43f5e" />
          <circle cx="49" cy="27" r="2.6" fill="#f59e0b" />
          <rect x="31" y="13" width="4.5" height="4.5" rx="1" fill="#10b981" transform="rotate(20 33 15)" />
          <rect x="45" y="34" width="4.5" height="4.5" rx="1" fill="#3b82f6" transform="rotate(-18 47 36)" />
          <path d="M36 25c2.5-2.5 5-3.5 8-3.5" fill="none" stroke="#ec4899" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      </svg>
    ),
  },
  // Reactions & Callouts
  {
    id: 'approved',
    label: 'Approved',
    category: 'reactions',
    defaultWidth: 184,
    defaultHeight: 80,
    render: () => (
      <svg viewBox="0 0 216 92" className="h-full w-full drop-shadow-md">
        <rect
          x="6"
          y="10"
          width="204"
          height="72"
          rx="18"
          fill="#ffffff"
        />
        <rect
          x="12"
          y="16"
          width="192"
          height="60"
          rx="13"
          fill="#10b981"
        />
        <rect
          x="17"
          y="21"
          width="182"
          height="50"
          rx="9"
          fill="none"
          stroke="#ecfdf5"
          strokeWidth="2.5"
          strokeDasharray="6 4"
        />
        <path
          d="M32 46 L40 54 L54 38"
          fill="none"
          stroke="#ffffff"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text
          x="127"
          y="47"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#ffffff"
          fontSize="17.5"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          letterSpacing="0.04em"
        >
          APPROVED
        </text>
      </svg>
    ),
  },
  {
    id: 'idea-bulb',
    label: 'Big Idea',
    category: 'reactions',
    defaultWidth: 116,
    defaultHeight: 116,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="47" fill="#fef3c7" />
        <path
          d="M60 22 C43 22 33 34 33 49 C33 59 39 66 44 73 C46 76 47 79 47 82 H73 C73 79 74 76 76 73 C81 66 87 59 87 49 C87 34 77 22 60 22 Z"
          fill="#fbbf24"
          stroke="#d97706"
          strokeWidth="3.5"
        />
        <path
          d="M48 45 C49 38 54 34 61 34"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <rect x="47" y="84" width="26" height="8" rx="4" fill="#64748b" />
        <rect x="51" y="94" width="18" height="6" rx="3" fill="#475569" />
      </svg>
    ),
  },
  {
    id: 'fire-spark',
    label: 'Hot Topic',
    category: 'reactions',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="47" fill="#fff1f2" />
        <path
          d="M63 19 C67 34 86 43 86 64 C86 81 74 95 58 95 C42 95 32 82 32 66 C32 54 38 45 45 39 C45 48 49 52 53 53 C50 40 54 27 63 19 Z"
          fill="#f97316"
          stroke="#ea580c"
          strokeWidth="3"
        />
        <path
          d="M60 52 C65 60 72 65 72 74 C72 83 66 89 58 89 C50 89 45 83 45 75 C45 68 49 62 54 58 C54 63 56 65 58 66 C57 60 58 56 60 52 Z"
          fill="#fde047"
        />
      </svg>
    ),
  },
  {
    id: 'wow-star',
    label: 'Wow!',
    category: 'reactions',
    defaultWidth: 132,
    defaultHeight: 120,
    render: () => (
      <svg viewBox="0 0 140 128" className="h-full w-full drop-shadow-md">
        <path
          d="M70 6 L85 26 L112 18 L112 44 L135 58 L118 78 L126 104 L98 102 L84 122 L66 105 L40 116 L40 90 L14 82 L28 58 L14 34 L42 34 L50 10 Z"
          fill="#ffffff"
        />
        <path
          d="M70 15 L83 32 L106 25 L106 47 L125 59 L110 76 L117 97 L94 95 L82 112 L67 98 L46 107 L46 85 L25 78 L36 58 L25 39 L47 39 L54 19 Z"
          fill="#6366f1"
        />
        <text
          x="70"
          y="71"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="24"
          fontWeight="900"
          fontFamily="Plus Jakarta Sans, sans-serif"
          transform="rotate(-7 70 64)"
        >
          WOW!
        </text>
      </svg>
    ),
  },
  {
    id: 'heart-love',
    label: 'Love It',
    category: 'reactions',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <path
          d="M60 106 C56 106 14 78 14 45 C14 25 29 13 46 13 C53 13 58 16 60 20 C62 16 67 13 74 13 C91 13 106 25 106 45 C106 78 64 106 60 106 Z"
          fill="#ffffff"
        />
        <path
          d="M60 97 C57 97 22 72 22 45 C22 30 33 21 46 21 C54 21 58 26 60 31 C62 26 66 21 74 21 C87 21 98 30 98 45 C98 72 63 97 60 97 Z"
          fill="#f43f5e"
        />
        <path
          d="M36 42 C36 34 42 30 48 31"
          fill="none"
          stroke="#fecdd3"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'hundred',
    label: '100% Ready',
    category: 'reactions',
    defaultWidth: 120,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 130 120" className="h-full w-full drop-shadow-md">
        <rect x="8" y="10" width="114" height="100" rx="26" fill="#ffffff" />
        <rect x="15" y="17" width="100" height="86" rx="20" fill="#ef4444" />
        <text
          x="65"
          y="67"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="36"
          fontWeight="900"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          100
        </text>
        <path d="M32 79 H98" stroke="#fecaca" strokeWidth="5" strokeLinecap="round" />
        <path d="M38 89 H92" stroke="#fecaca" strokeWidth="5" strokeLinecap="round" />
      </svg>
    ),
  },

  // Planning & Flow
  {
    id: 'priority-high',
    label: 'Top Priority',
    category: 'planning',
    defaultWidth: 176,
    defaultHeight: 72,
    render: () => (
      <svg viewBox="0 0 200 80" className="h-full w-full drop-shadow-md">
        <rect x="4" y="6" width="192" height="68" rx="18" fill="#ffffff" />
        <rect x="10" y="12" width="180" height="56" rx="13" fill="#e11d48" />
        <circle cx="34" cy="40" r="13" fill="#fff1f2" />
        <path d="M34 32 V42" stroke="#e11d48" strokeWidth="4" strokeLinecap="round" />
        <circle cx="34" cy="48" r="2.5" fill="#e11d48" />
        <text
          x="119"
          y="41"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#ffffff"
          fontSize="16.5"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          letterSpacing="0.04em"
        >
          PRIORITY
        </text>
      </svg>
    ),
  },
  {
    id: 'in-progress',
    label: 'In Progress',
    category: 'planning',
    defaultWidth: 192,
    defaultHeight: 72,
    render: () => (
      <svg viewBox="0 0 220 80" className="h-full w-full drop-shadow-md">
        <rect x="4" y="6" width="212" height="68" rx="18" fill="#ffffff" />
        <rect x="10" y="12" width="200" height="56" rx="13" fill="#f59e0b" />
        <circle cx="34" cy="40" r="13" fill="#fffbeb" />
        <path d="M34 32 V40 L40 44" fill="none" stroke="#d97706" strokeWidth="3.5" strokeLinecap="round" />
        <text
          x="129"
          y="41"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#ffffff"
          fontSize="15.5"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          letterSpacing="0.03em"
        >
          IN PROGRESS
        </text>
      </svg>
    ),
  },
  {
    id: 'done-check',
    label: 'Done',
    category: 'planning',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="46" fill="#059669" />
        <path
          d="M37 61 L53 77 L84 44"
          fill="none"
          stroke="#ffffff"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'rocket-launch',
    label: 'Launch',
    category: 'planning',
    defaultWidth: 116,
    defaultHeight: 116,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="47" fill="#e0e7ff" />
        <g transform="rotate(35 60 60)">
          <path
            d="M60 22 C73 35 76 54 74 74 H46 C44 54 47 35 60 22 Z"
            fill="#4f46e5"
          />
          <path d="M46 62 L32 76 L46 74 Z" fill="#f43f5e" />
          <path d="M74 62 L88 76 L74 74 Z" fill="#f43f5e" />
          <circle cx="60" cy="48" r="8" fill="#e0f2fe" stroke="#ffffff" strokeWidth="3" />
          <path d="M51 77 L60 96 L69 77 Z" fill="#f59e0b" />
        </g>
      </svg>
    ),
  },
  {
    id: 'target-goal',
    label: 'Goal',
    category: 'planning',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="45" fill="#ef4444" />
        <circle cx="60" cy="60" r="32" fill="#ffffff" />
        <circle cx="60" cy="60" r="20" fill="#ef4444" />
        <circle cx="60" cy="60" r="8" fill="#ffffff" />
        <path d="M96 24 L62 58" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M84 22 L98 22 L98 36" fill="none" stroke="#0ea5e9" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'question-callout',
    label: 'Question',
    category: 'planning',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="46" fill="#0284c7" />
        <path
          d="M45 46 C45 36 52 30 61 30 C71 30 77 36 77 45 C77 53 71 57 65 60 C61 62 60 65 60 70"
          fill="none"
          stroke="#ffffff"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <circle cx="60" cy="84" r="5.5" fill="#ffffff" />
      </svg>
    ),
  },

  // Pointers & Accents
  {
    id: 'arrow-right',
    label: 'Curved Arrow',
    category: 'pointers',
    defaultWidth: 152,
    defaultHeight: 84,
    render: () => (
      <svg viewBox="0 0 160 90" className="h-full w-full drop-shadow-md">
        <path
          d="M16 62 C46 20 96 18 134 48"
          fill="none"
          stroke="#ffffff"
          strokeWidth="18"
          strokeLinecap="round"
        />
        <path
          d="M116 24 L142 50 L108 58"
          fill="none"
          stroke="#ffffff"
          strokeWidth="18"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 62 C46 20 96 18 134 48"
          fill="none"
          stroke="#4f46e5"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path
          d="M116 24 L142 50 L108 58"
          fill="none"
          stroke="#4f46e5"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'pin-marker',
    label: 'Push Pin',
    category: 'pointers',
    defaultWidth: 94,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 100 120" className="h-full w-full drop-shadow-md">
        <path
          d="M50 110 L42 66 H20 C16 54 24 44 34 42 L38 22 H28 C24 14 32 8 50 8 C68 8 76 14 72 22 H62 L66 42 C76 44 84 54 80 66 H58 Z"
          fill="#ffffff"
        />
        <path d="M50 100 L45 64 H55 Z" fill="#94a3b8" />
        <path
          d="M36 18 H64 L61 44 C70 46 74 52 73 60 H27 C26 52 30 46 39 44 Z"
          fill="#e11d48"
        />
        <ellipse cx="50" cy="18" rx="18" ry="6" fill="#fb7185" />
      </svg>
    ),
  },
  {
    id: 'ribbon-highlight',
    label: 'Key Note',
    category: 'pointers',
    defaultWidth: 168,
    defaultHeight: 74,
    render: () => (
      <svg viewBox="0 0 184 80" className="h-full w-full drop-shadow-md">
        <path d="M8 14 H176 L162 40 L176 66 H8 L22 40 Z" fill="#ffffff" />
        <path d="M16 20 H166 L154 40 L166 60 H16 L28 40 Z" fill="#0d9488" />
        <text
          x="91"
          y="46"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="17"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
          letterSpacing="0.06em"
        >
          KEY NOTE
        </text>
      </svg>
    ),
  },
  {
    id: 'hand-pointer',
    label: 'Look Here',
    category: 'pointers',
    defaultWidth: 148,
    defaultHeight: 76,
    render: () => (
      <svg viewBox="0 0 160 84" className="h-full w-full drop-shadow-md">
        <rect x="6" y="8" width="148" height="68" rx="34" fill="#ffffff" />
        <rect x="12" y="14" width="136" height="56" rx="28" fill="#1e293b" />
        <text
          x="64"
          y="48"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="16"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          CHECK
        </text>
        <path
          d="M104 42 H130 M120 32 L131 42 L120 52"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },

  // Moods & Celebrations
  {
    id: 'trophy-win',
    label: 'Milestone',
    category: 'moods',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="46" fill="#fef9c3" />
        <path d="M37 32 H83 V52 C83 66 73 76 60 76 C47 76 37 66 37 52 Z" fill="#f59e0b" />
        <path d="M37 38 H25 C25 52 31 58 39 58" fill="none" stroke="#d97706" strokeWidth="5" strokeLinecap="round" />
        <path d="M83 38 H95 C95 52 89 58 81 58" fill="none" stroke="#d97706" strokeWidth="5" strokeLinecap="round" />
        <rect x="55" y="75" width="10" height="12" fill="#d97706" />
        <rect x="42" y="86" width="36" height="8" rx="4" fill="#b45309" />
      </svg>
    ),
  },
  {
    id: 'crown-top',
    label: 'Top Pick',
    category: 'moods',
    defaultWidth: 120,
    defaultHeight: 104,
    render: () => (
      <svg viewBox="0 0 130 112" className="h-full w-full drop-shadow-md">
        <path
          d="M16 86 L24 30 L50 52 L65 20 L80 52 L106 30 L114 86 Q114 96 102 96 H28 Q16 96 16 86 Z"
          fill="#ffffff"
        />
        <path
          d="M24 82 L31 38 L52 58 L65 30 L78 58 L99 38 L106 82 Z"
          fill="#eab308"
        />
        <rect x="24" y="82" width="82" height="9" rx="4.5" fill="#ca8a04" />
        <circle cx="65" cy="24" r="5" fill="#fde047" />
        <circle cx="29" cy="33" r="4.5" fill="#fde047" />
        <circle cx="101" cy="33" r="4.5" fill="#fde047" />
      </svg>
    ),
  },
  {
    id: 'sparkles-magic',
    label: 'Magic',
    category: 'moods',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="46" fill="#f3e8ff" />
        <path
          d="M58 24 L65 48 L89 55 L65 62 L58 86 L51 62 L27 55 L51 48 Z"
          fill="#8b5cf6"
        />
        <path
          d="M84 26 L87 34 L95 37 L87 40 L84 48 L81 40 L73 37 L81 34 Z"
          fill="#ec4899"
        />
        <circle cx="38" cy="81" r="5" fill="#38bdf8" />
      </svg>
    ),
  },
  {
    id: 'coffee-break',
    label: 'Workshop',
    category: 'moods',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="46" fill="#ffedd5" />
        <path d="M34 50 H78 V74 C78 84 70 91 56 91 C42 91 34 84 34 74 Z" fill="#9a3412" />
        <path d="M78 56 H86 C92 56 95 60 95 66 C95 72 91 76 85 76 H78" fill="none" stroke="#9a3412" strokeWidth="6" strokeLinecap="round" />
        <path d="M46 40 C46 34 51 32 51 27" fill="none" stroke="#ea580c" strokeWidth="4" strokeLinecap="round" />
        <path d="M62 40 C62 34 67 32 67 27" fill="none" stroke="#ea580c" strokeWidth="4" strokeLinecap="round" />
      </svg>
    ),
  },

  // Workshop & Collaboration Badges
  {
    id: 'mvp-badge',
    label: 'MVP',
    category: 'workshop',
    defaultWidth: 128,
    defaultHeight: 74,
    render: () => (
      <svg viewBox="0 0 140 80" className="h-full w-full drop-shadow-md">
        <rect x="4" y="6" width="132" height="68" rx="18" fill="#ffffff" />
        <rect x="10" y="12" width="120" height="56" rx="13" fill="#4f46e5" />
        <text x="70" y="48" textAnchor="middle" fill="#ffffff" fontSize="24" fontWeight="900" fontFamily="Plus Jakarta Sans, sans-serif" letterSpacing="0.08em">
          MVP
        </text>
      </svg>
    ),
  },
  {
    id: 'ship-it',
    label: 'Ship It',
    category: 'workshop',
    defaultWidth: 154,
    defaultHeight: 74,
    render: () => (
      <svg viewBox="0 0 168 80" className="h-full w-full drop-shadow-md">
        <rect x="4" y="6" width="160" height="68" rx="18" fill="#ffffff" />
        <rect x="10" y="12" width="148" height="56" rx="13" fill="#0d9488" />
        <path d="M28 45 L38 27 L48 45 L38 41 Z" fill="#fef08a" />
        <text x="98" y="47" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif" letterSpacing="0.06em">
          SHIP IT
        </text>
      </svg>
    ),
  },
  {
    id: 'blocked-flag',
    label: 'Blocked',
    category: 'workshop',
    defaultWidth: 158,
    defaultHeight: 74,
    render: () => (
      <svg viewBox="0 0 172 80" className="h-full w-full drop-shadow-md">
        <rect x="4" y="6" width="164" height="68" rx="18" fill="#ffffff" />
        <rect x="10" y="12" width="152" height="56" rx="13" fill="#be123c" />
        <circle cx="34" cy="40" r="12" fill="none" stroke="#ffe4e6" strokeWidth="3.5" />
        <path d="M26 48 L42 32" stroke="#ffe4e6" strokeWidth="3.5" strokeLinecap="round" />
        <text x="98" y="46" textAnchor="middle" fill="#ffffff" fontSize="17" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif" letterSpacing="0.05em">
          BLOCKED
        </text>
      </svg>
    ),
  },
  {
    id: 'needs-review',
    label: 'Review',
    category: 'workshop',
    defaultWidth: 156,
    defaultHeight: 74,
    render: () => (
      <svg viewBox="0 0 170 80" className="h-full w-full drop-shadow-md">
        <rect x="4" y="6" width="162" height="68" rx="18" fill="#ffffff" />
        <rect x="10" y="12" width="150" height="56" rx="13" fill="#7c3aed" />
        <circle cx="33" cy="38" r="9" fill="none" stroke="#ede9fe" strokeWidth="3.5" />
        <path d="M40 45 L46 51" stroke="#ede9fe" strokeWidth="3.5" strokeLinecap="round" />
        <text x="99" y="46" textAnchor="middle" fill="#ffffff" fontSize="17" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif" letterSpacing="0.05em">
          REVIEW
        </text>
      </svg>
    ),
  },
  {
    id: 'plus-one',
    label: '+1 Vote',
    category: 'reactions',
    defaultWidth: 108,
    defaultHeight: 108,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="46" fill="#2563eb" />
        <text x="58" y="74" textAnchor="middle" fill="#ffffff" fontSize="42" fontWeight="900" fontFamily="Plus Jakarta Sans, sans-serif">
          +1
        </text>
      </svg>
    ),
  },
  {
    id: 'thumbs-up',
    label: 'Agree',
    category: 'reactions',
    defaultWidth: 110,
    defaultHeight: 110,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="46" fill="#dcfce7" />
        <rect x="30" y="54" width="14" height="32" rx="4" fill="#16a34a" />
        <path d="M48 56 L58 34 C61 30 67 32 67 38 L65 50 H83 C88 50 91 54 90 59 L86 80 C85 84 81 86 77 86 H48 Z" fill="#22c55e" stroke="#15803d" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'warning-alert',
    label: 'Risk / Alert',
    category: 'workshop',
    defaultWidth: 116,
    defaultHeight: 108,
    render: () => (
      <svg viewBox="0 0 128 118" className="h-full w-full drop-shadow-md">
        <path d="M64 8 L120 106 Q123 112 116 112 H12 Q5 112 8 106 Z" fill="#ffffff" />
        <path d="M64 18 L111 102 H17 Z" fill="#f59e0b" stroke="#d97706" strokeWidth="3" strokeLinejoin="round" />
        <path d="M64 46 V74" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" />
        <circle cx="64" cy="88" r="5" fill="#ffffff" />
      </svg>
    ),
  },
  {
    id: 'new-tag',
    label: 'New',
    category: 'workshop',
    defaultWidth: 128,
    defaultHeight: 74,
    render: () => (
      <svg viewBox="0 0 140 80" className="h-full w-full drop-shadow-md">
        <rect x="4" y="6" width="132" height="68" rx="34" fill="#ffffff" />
        <rect x="10" y="12" width="120" height="56" rx="28" fill="#0284c7" />
        <text x="70" y="48" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="900" fontFamily="Plus Jakarta Sans, sans-serif" letterSpacing="0.08em">
          NEW
        </text>
      </svg>
    ),
  },
  {
    id: 'brainstorm-cloud',
    label: 'Brainstorm',
    category: 'workshop',
    defaultWidth: 132,
    defaultHeight: 104,
    render: () => (
      <svg viewBox="0 0 148 116" className="h-full w-full drop-shadow-md">
        <path d="M38 92 H112 C127 92 138 81 138 66 C138 53 128 42 115 40 C110 22 94 10 74 10 C53 10 36 25 33 45 C19 48 10 59 10 72 C10 83 22 92 38 92 Z" fill="#ffffff" />
        <path d="M40 84 H110 C121 84 130 76 130 65 C130 55 122 47 111 46 C106 30 92 18 74 18 C56 18 42 31 40 49 C28 51 18 60 18 70 C18 78 28 84 40 84 Z" fill="#38bdf8" />
        <path d="M77 35 L64 56 H76 L71 74 L86 52 H74 Z" fill="#fef08a" />
      </svg>
    ),
  },
  {
    id: 'star-gold',
    label: 'Favorite',
    category: 'moods',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <path d="M60 8 L75 39 L110 44 L85 68 L91 103 L60 87 L29 103 L35 68 L10 44 L45 39 Z" fill="#ffffff" stroke="#ffffff" strokeWidth="8" strokeLinejoin="round" />
        <path d="M60 16 L73 43 L103 47 L81 68 L86 98 L60 84 L34 98 L39 68 L17 47 L47 43 Z" fill="#fbbf24" stroke="#d97706" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'speech-wow',
    label: 'Discuss',
    category: 'workshop',
    defaultWidth: 136,
    defaultHeight: 108,
    render: () => (
      <svg viewBox="0 0 150 118" className="h-full w-full drop-shadow-md">
        <path d="M22 14 H128 C136 14 142 20 142 28 V74 C142 82 136 88 128 88 H62 L34 108 V88 H22 C14 88 8 82 8 74 V28 C8 20 14 14 22 14 Z" fill="#ffffff" />
        <path d="M24 20 H126 C131 20 135 24 135 29 V73 C135 78 131 82 126 82 H60 L40 97 V82 H24 C19 82 15 78 15 73 V29 C15 24 19 20 24 20 Z" fill="#1e293b" />
        <circle cx="52" cy="51" r="6" fill="#38bdf8" />
        <circle cx="75" cy="51" r="6" fill="#818cf8" />
        <circle cx="98" cy="51" r="6" fill="#f472b6" />
      </svg>
    ),
  },
  {
    id: 'sprint-bolt',
    label: 'Fast Track',
    category: 'planning',
    defaultWidth: 108,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 124" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="62" r="54" fill="#ffffff" />
        <circle cx="60" cy="62" r="46" fill="#eef2ff" />
        <path d="M67 22 L34 66 H58 L52 102 L87 56 H63 Z" fill="#4f46e5" stroke="#312e81" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'milestone-flag',
    label: 'Milestone Flag',
    category: 'planning',
    defaultWidth: 108,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 124" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="62" r="54" fill="#ffffff" />
        <circle cx="60" cy="62" r="46" fill="#ecfdf5" />
        <path d="M40 94 V30" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
        <path d="M43 32 H86 L74 47 L86 62 H43 Z" fill="#10b981" stroke="#047857" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'arrow-loop',
    label: 'Iterate',
    category: 'pointers',
    defaultWidth: 112,
    defaultHeight: 112,
    render: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="60" r="54" fill="#ffffff" />
        <circle cx="60" cy="60" r="46" fill="#f0fdfa" />
        <path d="M84 56 A25 25 0 1 1 76 38" fill="none" stroke="#0d9488" strokeWidth="9" strokeLinecap="round" />
        <path d="M77 24 L82 42 L64 42" fill="none" stroke="#0d9488" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'confetti-party',
    label: 'Celebrate',
    category: 'moods',
    defaultWidth: 116,
    defaultHeight: 116,
    render: () => (
      <svg viewBox="0 0 124 124" className="h-full w-full drop-shadow-md">
        <circle cx="62" cy="62" r="56" fill="#ffffff" />
        <circle cx="62" cy="62" r="48" fill="#fdf2f8" />
        <path d="M32 90 L48 48 L76 76 Z" fill="#f59e0b" stroke="#d97706" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="68" cy="36" r="5" fill="#ec4899" />
        <circle cx="86" cy="48" r="5" fill="#6366f1" />
        <circle cx="84" cy="68" r="4.5" fill="#10b981" />
        <path d="M58 28 L61 36 M90 34 L82 39 M94 60 L88 61" stroke="#f43f5e" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'focus-eye',
    label: 'Focus',
    category: 'pointers',
    defaultWidth: 124,
    defaultHeight: 92,
    render: () => (
      <svg viewBox="0 0 136 100" className="h-full w-full drop-shadow-md">
        <path d="M10 50 C26 20 50 12 68 12 C86 12 110 20 126 50 C110 80 86 88 68 88 C50 88 26 80 10 50 Z" fill="#ffffff" />
        <path d="M19 50 C33 27 52 20 68 20 C84 20 103 27 117 50 C103 73 84 80 68 80 C52 80 33 73 19 50 Z" fill="#e0e7ff" stroke="#4f46e5" strokeWidth="4" />
        <circle cx="68" cy="50" r="18" fill="#4f46e5" />
        <circle cx="68" cy="50" r="8" fill="#0f172a" />
        <circle cx="74" cy="44" r="4" fill="#ffffff" />
      </svg>
    ),
  },
];

export function getStickerById(stickerId?: string): WhiteboardStickerDef | undefined {
  if (!stickerId) return undefined;
  return WHITEBOARD_STICKERS.find((s) => s.id === stickerId);
}

export type WhiteboardTemplateId =
  | 'blank'
  | 'brainstorming'
  | 'roadmap'
  | 'userflow'
  | 'workshop'
  | 'research';

export function buildWhiteboardTemplateItems(
  templateId: WhiteboardTemplateId,
  title: string,
  uid: string
): Record<string, WhiteboardItemRecord> {
  const now = Date.now();
  const items: Record<string, WhiteboardItemRecord> = {};
  let z = 1;
  const push = (partial: Omit<WhiteboardItemRecord, 'id' | 'zIndex' | 'updatedBy' | 'updatedAtMs'>) => {
    const id = createId('item');
    items[id] = {
      ...partial,
      id,
      zIndex: z++,
      updatedBy: uid,
      updatedAtMs: now,
    };
    return id;
  };

  if (templateId === 'blank') {
    push({
      kind: 'sticky',
      x: 120,
      y: 120,
      width: 240,
      height: 190,
      color: STICKY_NOTE_COLORS[0].bg,
      text: `${title}\n\nDrop text, images, link cards, YouTube videos, or stickers anywhere on this board.`,
    });
    return items;
  }

  if (templateId === 'brainstorming') {
    push({
      kind: 'text',
      x: 60,
      y: 44,
      width: 560,
      height: 70,
      text: title || 'Brainstorming Canvas',
      fontSize: 'xl',
      fontWeight: 'bold',
      textAlign: 'left',
    });
    push({
      kind: 'sticky',
      x: 60,
      y: 148,
      width: 240,
      height: 200,
      color: STICKY_NOTE_COLORS[0].bg,
      text: 'How Might We...\n\n• Reduce first-time setup to under 60 seconds\n• Make sharing feel effortless',
      rotation: -1,
    });
    push({
      kind: 'sticky',
      x: 332,
      y: 148,
      width: 240,
      height: 200,
      color: STICKY_NOTE_COLORS[4].bg,
      text: 'Bold Concepts\n\n• Interactive template previews\n• Live guided walkthroughs',
      rotation: 1,
    });
    push({
      kind: 'sticky',
      x: 604,
      y: 148,
      width: 240,
      height: 200,
      color: STICKY_NOTE_COLORS[1].bg,
      text: 'Quick Experiments\n\n• Prototype with 5 users\n• Measure completion rate',
      rotation: -1,
    });
    push({
      kind: 'sticky',
      x: 876,
      y: 148,
      width: 240,
      height: 200,
      color: STICKY_NOTE_COLORS[3].bg,
      text: 'Parking Lot & Questions\n\n• Offline sync edge cases\n• Enterprise export needs',
      rotation: 1,
    });
    push({
      kind: 'sticker',
      x: 644,
      y: 28,
      width: 104,
      height: 104,
      stickerId: 'idea-bulb',
      rotation: 6,
    });
    push({
      kind: 'sticker',
      x: 990,
      y: 368,
      width: 104,
      height: 104,
      stickerId: 'fire-spark',
      rotation: -5,
    });
    return items;
  }

  if (templateId === 'roadmap') {
    push({
      kind: 'text',
      x: 60,
      y: 44,
      width: 540,
      height: 68,
      text: title || 'Project Roadmap',
      fontSize: 'xl',
      fontWeight: 'bold',
      textAlign: 'left',
    });
    // Phase headers
    push({
      kind: 'text',
      x: 60,
      y: 136,
      width: 250,
      height: 48,
      text: 'Now · Q1 Foundation',
      fontSize: 'lg',
      fontWeight: 'bold',
      textAlign: 'left',
    });
    push({
      kind: 'text',
      x: 360,
      y: 136,
      width: 250,
      height: 48,
      text: 'Next · Q2 Beta',
      fontSize: 'lg',
      fontWeight: 'bold',
      textAlign: 'left',
    });
    push({
      kind: 'text',
      x: 660,
      y: 136,
      width: 250,
      height: 48,
      text: 'Later · Q3 Launch',
      fontSize: 'lg',
      fontWeight: 'bold',
      textAlign: 'left',
    });
    // Phase cards
    push({
      kind: 'sticky',
      x: 60,
      y: 196,
      width: 250,
      height: 154,
      color: STICKY_NOTE_COLORS[2].bg,
      text: 'Core Architecture\n\nFinalize schema, auth rules, and baseline telemetry.',
    });
    push({
      kind: 'sticky',
      x: 60,
      y: 370,
      width: 250,
      height: 154,
      color: STICKY_NOTE_COLORS[0].bg,
      text: 'Design System\n\nFinalize responsive components and light/dark contrast.',
    });
    push({
      kind: 'sticky',
      x: 360,
      y: 196,
      width: 250,
      height: 154,
      color: STICKY_NOTE_COLORS[1].bg,
      text: 'Private Beta Cohort\n\nOnboard 20 design partners and collect weekly feedback.',
    });
    push({
      kind: 'sticky',
      x: 360,
      y: 370,
      width: 250,
      height: 154,
      color: STICKY_NOTE_COLORS[4].bg,
      text: 'Collaboration Polish\n\nLive cursors, permissions, and workspace sharing.',
    });
    push({
      kind: 'sticky',
      x: 660,
      y: 196,
      width: 250,
      height: 154,
      color: STICKY_NOTE_COLORS[5].bg,
      text: 'Public Release\n\nLaunch site, template gallery, and onboarding tour.',
    });
    push({
      kind: 'sticker',
      x: 800,
      y: 374,
      width: 112,
      height: 112,
      stickerId: 'rocket-launch',
      rotation: 6,
    });
    return items;
  }

  if (templateId === 'userflow') {
    push({
      kind: 'text',
      x: 60,
      y: 44,
      width: 520,
      height: 68,
      text: title || 'User Flow Storyboard',
      fontSize: 'xl',
      fontWeight: 'bold',
      textAlign: 'left',
    });
    push({
      kind: 'sticky',
      x: 60,
      y: 164,
      width: 220,
      height: 190,
      color: STICKY_NOTE_COLORS[2].bg,
      text: '01 · Entry Point\n\nUser lands on homepage or opens a shared invite link.',
    });
    push({
      kind: 'sticker',
      x: 292,
      y: 220,
      width: 84,
      height: 68,
      stickerId: 'arrow-right',
    });
    push({
      kind: 'sticky',
      x: 388,
      y: 164,
      width: 220,
      height: 190,
      color: STICKY_NOTE_COLORS[0].bg,
      text: '02 · Quick Setup\n\nSign in with Google and pick a starter template.',
    });
    push({
      kind: 'sticker',
      x: 620,
      y: 220,
      width: 84,
      height: 68,
      stickerId: 'arrow-right',
    });
    push({
      kind: 'sticky',
      x: 716,
      y: 164,
      width: 220,
      height: 190,
      color: STICKY_NOTE_COLORS[1].bg,
      text: '03 · Core Action\n\nCo-edit board, drop notes & links, and share with team.',
    });
    push({
      kind: 'sticky',
      x: 388,
      y: 392,
      width: 220,
      height: 150,
      color: STICKY_NOTE_COLORS[3].bg,
      text: 'Friction Check\n\nWhat happens if an invite link expires or is view-only?',
    });
    push({
      kind: 'sticker',
      x: 760,
      y: 390,
      width: 164,
      height: 84,
      stickerId: 'approved',
      rotation: -4,
    });
    return items;
  }

  if (templateId === 'workshop') {
    const headerId = createId('item');
    const s1 = createId('item');
    const s2 = createId('item');
    const s3 = createId('item');
    const st = createId('item');

    items[headerId] = {
      id: headerId,
      kind: 'text',
      x: 80,
      y: 60,
      width: 460,
      height: 76,
      zIndex: 1,
      text: title || 'Team Workshop',
      fontSize: 'xl',
      fontWeight: 'bold',
      textAlign: 'left',
      updatedBy: uid,
      updatedAtMs: now,
    };
    items[s1] = {
      id: s1,
      kind: 'sticky',
      x: 80,
      y: 170,
      width: 230,
      height: 190,
      zIndex: 2,
      color: STICKY_NOTE_COLORS[0].bg,
      text: 'What is working well?\n\n• Fast iteration\n• Clear alignment',
      updatedBy: uid,
      updatedAtMs: now,
    };
    items[s2] = {
      id: s2,
      kind: 'sticky',
      x: 340,
      y: 170,
      width: 230,
      height: 190,
      zIndex: 3,
      color: STICKY_NOTE_COLORS[2].bg,
      text: 'Ideas to explore\n\n• Prototype v2\n• User feedback session',
      updatedBy: uid,
      updatedAtMs: now,
    };
    items[s3] = {
      id: s3,
      kind: 'sticky',
      x: 600,
      y: 170,
      width: 230,
      height: 190,
      zIndex: 4,
      color: STICKY_NOTE_COLORS[1].bg,
      text: 'Next actions\n\n• Assign owners\n• Set weekly check-in',
      updatedBy: uid,
      updatedAtMs: now,
    };
    items[st] = {
      id: st,
      kind: 'sticker',
      x: 560,
      y: 44,
      width: 112,
      height: 112,
      zIndex: 5,
      stickerId: 'rocket-launch',
      rotation: -6,
      updatedBy: uid,
      updatedAtMs: now,
    };
    return items;
  }

  // research template
  const headingId = createId('item');
  const noteId = createId('item');
  const browserId = createId('item');
  const stickerId = createId('item');

  items[headingId] = {
    id: headingId,
    kind: 'text',
    x: 80,
    y: 50,
    width: 480,
    height: 76,
    zIndex: 1,
    text: title || 'Research & References Board',
    fontSize: 'xl',
    fontWeight: 'bold',
    textAlign: 'left',
    updatedBy: uid,
    updatedAtMs: now,
  };
  items[noteId] = {
    id: noteId,
    kind: 'sticky',
    x: 80,
    y: 160,
    width: 250,
    height: 220,
    zIndex: 2,
    color: STICKY_NOTE_COLORS[4].bg,
    text: 'Key Research Notes\n\nPin live docs, reference articles, YouTube talks, and visual screenshots side by side.',
    updatedBy: uid,
    updatedAtMs: now,
  };
  items[browserId] = {
    id: browserId,
    kind: 'browser',
    x: 365,
    y: 160,
    width: 340,
    height: 248,
    zIndex: 3,
    url: 'https://en.wikipedia.org/wiki/Mind_map',
    title: 'Mind map — Wikipedia',
    siteName: 'Wikipedia',
    text: 'A diagram used to visually organize information into a hierarchy, showing relationships among pieces of the whole.',
    faviconUrl: 'https://www.google.com/s2/favicons?domain=en.wikipedia.org&sz=128',
    updatedBy: uid,
    updatedAtMs: now,
  };
  items[stickerId] = {
    id: stickerId,
    kind: 'sticker',
    x: 780,
    y: 48,
    width: 116,
    height: 116,
    zIndex: 4,
    stickerId: 'idea-bulb',
    rotation: 8,
    updatedBy: uid,
    updatedAtMs: now,
  };

  return items;
}
