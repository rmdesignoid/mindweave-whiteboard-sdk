import type { OnlineGifItem, OnlineStickerItem, OnlineStickerCategory } from '../components/WhiteboardMediaPicker.js';

export type WhiteboardTheme = 'paper' | 'sand' | 'ice' | 'slate' | 'midnight' | 'charcoal';

export type WhiteboardItemKind =
  | 'text'
  | 'sticky'
  | 'image'
  | 'browser'
  | 'youtube'
  | 'sticker'
  | 'shape'
  | 'drawing'
  | 'widget'
  | 'arrow'
  | 'gif'
  | 'page';

export type WhiteboardArrowAnchor = 'top' | 'right' | 'bottom' | 'left';
export type WhiteboardArrowCurveType = 'straight' | 'curved';
export type WhiteboardArrowStrokeStyle = 'solid' | 'dashed' | 'dotted';
export type WhiteboardArrowHeadStyle = 'end' | 'both' | 'none';

export interface WhiteboardArrowBinding {
  itemId: string;
  anchor: WhiteboardArrowAnchor;
}

export interface WhiteboardArrowData {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  curveType: WhiteboardArrowCurveType;
  curveOffset: number;
  strokeStyle?: WhiteboardArrowStrokeStyle;
  headStyle?: WhiteboardArrowHeadStyle;
  startBinding?: WhiteboardArrowBinding | null;
  endBinding?: WhiteboardArrowBinding | null;
}

export type WhiteboardShapeType =
  | 'rectangle'
  | 'rounded'
  | 'circle'
  | 'diamond'
  | 'triangle'
  | 'arrow-right';

export type WhiteboardWidgetType = 'timer' | 'poll' | 'spinner' | 'checklist';

export interface TimerWidgetData {
  durationSec: number;
  remainingSec: number;
  running: boolean;
  startedAtMs?: number | null;
  soundEnabled?: boolean;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface PollWidgetData {
  question: string;
  options: PollOption[];
}

export interface SpinnerWidgetData {
  title: string;
  entries: string[];
  selectedIndex?: number | null;
  spinNonce?: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface ChecklistWidgetData {
  title: string;
  items: ChecklistItem[];
}

export type WhiteboardWidgetData =
  | TimerWidgetData
  | PollWidgetData
  | SpinnerWidgetData
  | ChecklistWidgetData;

export type WhiteboardFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type WhiteboardTextAlign = 'left' | 'center' | 'right';

export interface WhiteboardItemRecord {
  id: string;
  kind: WhiteboardItemKind;
  pageId?: string;
  pageOrder?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  rotation?: number;
  color?: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shapeType?: WhiteboardShapeType;
  arrowData?: WhiteboardArrowData;
  svgPath?: string;
  viewBoxWidth?: number;
  viewBoxHeight?: number;
  widgetType?: WhiteboardWidgetType;
  widgetData?: WhiteboardWidgetData;
  text?: string;
  fontSize?: WhiteboardFontSize;
  fontWeight?: 'normal' | 'semibold' | 'bold';
  textAlign?: WhiteboardTextAlign;
  url?: string;
  giphyId?: string;
  stillUrl?: string;
  mediaUrl?: string;
  paused?: boolean;
  thumbnailUrl?: string;
  faviconUrl?: string;
  siteName?: string;
  compact?: boolean;
  videoId?: string;
  title?: string;
  stickerId?: string;
  stickerIcon?: string;
  updatedBy: string;
  updatedAtMs: number;
}

export interface WhiteboardDocument {
  version: 1;
  items: Record<string, WhiteboardItemRecord>;
}

export interface WhiteboardLinkPreview {
  title?: string;
  description?: string;
  siteName?: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
}

export interface WhiteboardGifResults {
  items: OnlineGifItem[];
  nextPos?: string | null;
  provider?: OnlineGifItem['provider'] | null;
}

export interface WhiteboardGiphyService {
  attributionImageUrl: string;
  search: (query: string, cursor: string | null, signal: AbortSignal) => Promise<WhiteboardGifResults>;
  resolve: (id: string, signal: AbortSignal) => Promise<OnlineGifItem | null>;
}

export interface WhiteboardMediaServices {
  giphy?: WhiteboardGiphyService;
  resolveLinkPreview?: (url: string, signal: AbortSignal) => Promise<WhiteboardLinkPreview | null>;
  searchStickers?: (query: string, category: OnlineStickerCategory, signal: AbortSignal) => Promise<OnlineStickerItem[]>;
  searchGifs?: (query: string, cursor: string | null, signal: AbortSignal) => Promise<WhiteboardGifResults>;
}

export interface WhiteboardProps {
  initialDocument?: WhiteboardDocument;
  onChange?: (document: WhiteboardDocument) => void;
  readOnly?: boolean;
  title?: string;
  actorId?: string;
  theme?: WhiteboardTheme;
  defaultTheme?: WhiteboardTheme;
  onThemeChange?: (theme: WhiteboardTheme) => void;
  media?: WhiteboardMediaServices;
}
