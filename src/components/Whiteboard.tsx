import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  getIconifySvgUrl,
  isMulticolorIconifyId,
  sanitizeHttpUrl,
  sanitizeImageUrl,
  sanitizeYouTubeVideoId,
} from '../lib/safeUrl.js';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  ArrowUpRight,
  BarChart3,
  Bold,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  Dices,
  ExternalLink,
  GripHorizontal,
  Hand,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Maximize2,
  Minus,
  MousePointer2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Redo2,
  RotateCcw,
  RotateCw,
  Search,
  Shapes,
  Smile,
  Sparkles,
  Spline,
  StickyNote,
  Timer,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { getCanvasThemePreset } from '../lib/canvasThemes.js';
import { createId } from '../lib/createId.js';
import {
  buildArrowHeadPath,
  computeArrowGeometry,
  findNearestSnapAnchor,
  getArrowStrokeDasharray,
  getElementAnchorPoints,
  projectMidpointToCurveOffset,
  resolveArrowEndpoints,
  type AnchorSnapTarget,
  type WorldBox,
} from '../lib/whiteboardArrows.js';
import {
  buildSmoothRoundedSvgPath,
  normalizeStrokeToDrawingBox,
  PENCIL_COLORS,
  PENCIL_STROKE_WIDTHS,
  shouldAppendStrokePoint,
  smoothStrokePoints,
  type Point2D,
} from '../lib/whiteboardDrawing.js';
import { compareWhiteboardLayerAsc } from '../lib/whiteboardLayers.js';
import { getBuiltInIconById, ICON_COLOR_SWATCHES } from '../lib/whiteboardIcons.js';
import {
  compressImageFileToDataUrl,
  extractYouTubeVideoId,
  getHostnameLabel,
  getStickerById,
  getStickyPalette,
  sanitizeBoardUrl,
  STICKY_NOTE_COLORS,
} from '../lib/whiteboardStickers.js';
import type {
  WhiteboardArrowData,
  WhiteboardProps,
  WhiteboardFontSize,
  WhiteboardItemRecord,
  WhiteboardShapeType,
  WhiteboardWidgetData,
  WhiteboardWidgetType,
} from '../types/whiteboard.js';
import { Tooltip } from './Tooltip.js';
import { WhiteboardBackgroundPicker } from './WhiteboardBackgroundPicker.js';
import { WhiteboardBoardSwitcher, type WhiteboardPageInfo } from './WhiteboardBoardSwitcher.js';
import { WhiteboardElementsPanel } from './WhiteboardElementsPanel.js';
import { WhiteboardGifItem } from './WhiteboardGifItem.js';
import { WhiteboardLinkCard } from './WhiteboardLinkCard.js';
import { WhiteboardMediaPicker, type OnlineStickerItem } from './WhiteboardMediaPicker.js';
import {
  renderShapeGlyphSvg,
  SHAPE_FILL_SWATCHES,
  SHAPE_OPTIONS,
  SHAPE_STROKE_SWATCHES,
  WhiteboardShapeItem,
} from './WhiteboardShapeItem.js';
import {
  createDefaultWidgetData,
  WIDGET_CATALOG,
  WhiteboardWidgetCard,
} from './WhiteboardWidgetCard.js';


type ToolMode = 'select' | 'hand' | 'pencil' | 'arrow';
type PopoverMode = 'image' | 'browser' | 'youtube' | 'stickers' | 'shapes' | 'widgets' | null;

interface SnapGuideLine {
  orientation: 'v' | 'h';
  pos: number;
  from: number;
  to: number;
}

interface WorldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function normalizeRotationDeg(deg: number): number {
  let wrapped = ((deg + 180) % 360 + 360) % 360 - 180;
  if (wrapped === -180) wrapped = 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

function isRotatableKind(kind: WhiteboardItemRecord['kind']): boolean {
  return kind === 'sticker' || kind === 'sticky' || kind === 'shape' || kind === 'drawing';
}

function computeSnapAlignment(
  movingBox: WorldRect,
  excludeIds: Set<string>,
  pageItems: WhiteboardItemRecord[],
  zoom: number
): { snapDx: number; snapDy: number; guides: SnapGuideLine[] } {
  const threshold = Math.max(4, Math.min(12, 7 / Math.max(0.35, zoom)));
  const mLeft = movingBox.x;
  const mCenterX = movingBox.x + movingBox.width / 2;
  const mRight = movingBox.x + movingBox.width;
  const mTop = movingBox.y;
  const mCenterY = movingBox.y + movingBox.height / 2;
  const mBottom = movingBox.y + movingBox.height;

  const movingXs = [mLeft, mCenterX, mRight];
  const movingYs = [mTop, mCenterY, mBottom];

  let bestAbsDx = threshold + 0.001;
  let bestDx = 0;
  let snappedAxisX: number | null = null;

  let bestAbsDy = threshold + 0.001;
  let bestDy = 0;
  let snappedAxisY: number | null = null;

  for (const other of pageItems) {
    if (excludeIds.has(other.id)) continue;
    const oXs = [other.x, other.x + other.width / 2, other.x + other.width];
    const oYs = [other.y, other.y + other.height / 2, other.y + other.height];

    for (const mx of movingXs) {
      for (const ox of oXs) {
        const diff = ox - mx;
        const abs = Math.abs(diff);
        if (abs < bestAbsDx) {
          bestAbsDx = abs;
          bestDx = diff;
          snappedAxisX = ox;
        }
      }
    }

    for (const my of movingYs) {
      for (const oy of oYs) {
        const diff = oy - my;
        const abs = Math.abs(diff);
        if (abs < bestAbsDy) {
          bestAbsDy = abs;
          bestDy = diff;
          snappedAxisY = oy;
        }
      }
    }
  }

  const guides: SnapGuideLine[] = [];
  const finalTop = mTop + bestDy;
  const finalBottom = mBottom + bestDy;
  const finalLeft = mLeft + bestDx;
  const finalRight = mRight + bestDx;

  if (snappedAxisX !== null) {
    let minY = finalTop;
    let maxY = finalBottom;
    for (const other of pageItems) {
      if (excludeIds.has(other.id)) continue;
      const matchesX =
        Math.abs(other.x - snappedAxisX) < 0.6 ||
        Math.abs(other.x + other.width / 2 - snappedAxisX) < 0.6 ||
        Math.abs(other.x + other.width - snappedAxisX) < 0.6;
      if (matchesX) {
        minY = Math.min(minY, other.y);
        maxY = Math.max(maxY, other.y + other.height);
      }
    }
    guides.push({
      orientation: 'v',
      pos: snappedAxisX,
      from: minY - 14,
      to: maxY + 14,
    });
  }

  if (snappedAxisY !== null) {
    let minX = finalLeft;
    let maxX = finalRight;
    for (const other of pageItems) {
      if (excludeIds.has(other.id)) continue;
      const matchesY =
        Math.abs(other.y - snappedAxisY) < 0.6 ||
        Math.abs(other.y + other.height / 2 - snappedAxisY) < 0.6 ||
        Math.abs(other.y + other.height - snappedAxisY) < 0.6;
      if (matchesY) {
        minX = Math.min(minX, other.x);
        maxX = Math.max(maxX, other.x + other.width);
      }
    }
    guides.push({
      orientation: 'h',
      pos: snappedAxisY,
      from: minX - 14,
      to: maxX + 14,
    });
  }

  return { snapDx: bestDx, snapDy: bestDy, guides };
}

const DEFAULT_PAGE_ID = 'page_main';

const TEXT_COLORS = [
  '#0f172a',
  '#475569',
  '#2563eb',
  '#0d9488',
  '#d97706',
  '#e11d48',
  '#7c3aed',
  '#ffffff',
] as const;

const FONT_SIZE_CLASSES: Record<WhiteboardFontSize, string> = {
  sm: 'text-sm leading-relaxed',
  md: 'text-base leading-relaxed',
  lg: 'text-xl leading-snug',
  xl: 'text-3xl leading-tight font-display',
};

function isBoardEvent(event: Event, root: HTMLDivElement | null): boolean {
  return event.target instanceof Element && event.target.closest('.mw-whiteboard') === root;
}

function normalizeSearchTerm(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function Whiteboard({
  initialDocument,
  onChange,
  readOnly = false,
  title = 'Whiteboard',
  actorId = 'local',
  theme: controlledTheme,
  defaultTheme = 'paper',
  onThemeChange,
  media,
}: WhiteboardProps) {
  const [items, setItems] = useState<Record<string, WhiteboardItemRecord>>(
    () => structuredClone(initialDocument?.items ?? {})
  );
  const lastReportedItems = useRef(items);
  const [localTheme, setLocalTheme] = useState(defaultTheme);
  const theme = controlledTheme ?? localTheme;

  useEffect(() => {
    if (lastReportedItems.current === items) return;
    lastReportedItems.current = items;
    onChange?.({ version: 1, items: structuredClone(items) });
  }, [items, onChange]);

  // Viewport (infinite pan & zoom)
  const [viewport, setViewport] = useState({ x: 80, y: 80, zoom: 1 });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  // Tool & interaction state
  const [tool, setTool] = useState<ToolMode>('select');
  const [spacePressed, setSpacePressed] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const selectedId = useMemo(
    () => (selectedIds.size === 1 ? Array.from(selectedIds)[0] : null),
    [selectedIds]
  );
  const setSelectedId = useCallback(
    (next: string | null | ((curr: string | null) => string | null)) => {
      setSelectedIds((prev) => {
        const curr = prev.size === 1 ? Array.from(prev)[0] : null;
        const resolved = typeof next === 'function' ? next(curr) : next;
        if (!resolved) {
          return prev.size === 0 ? prev : new Set();
        }
        if (prev.size === 1 && prev.has(resolved)) return prev;
        return new Set([resolved]);
      });
    },
    []
  );
  const [marqueeRect, setMarqueeRect] = useState<WorldRect | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [interactiveEmbedId, setInteractiveEmbedId] = useState<string | null>(null);
  const [activePopover, setActivePopover] = useState<PopoverMode>(null);

  // Arrow creation, endpoint dragging, magnetic snap, and live bound-arrow tracking
  const [arrowHoverSnap, setArrowHoverSnap] = useState<AnchorSnapTarget | null>(null);
  const [liveArrowDraft, setLiveArrowDraft] = useState<WhiteboardArrowData | null>(null);
  const [liveArrowEdit, setLiveArrowEdit] = useState<{
    id: string;
    arrowData: WhiteboardArrowData;
  } | null>(null);
  const [liveMovedBoxes, setLiveMovedBoxes] = useState<Map<string, WorldBox> | null>(null);

  // Debounced pan/zoom activity flag so GIF animations pause during canvas transforms
  const [isViewportTransforming, setIsViewportTransforming] = useState(false);
  const viewportTransformTimerRef = useRef<number | null>(null);
  const hasMountedViewportRef = useRef(false);

  // Multi-board pages & Elements panel state
  const [activePageId, setActivePageId] = useState<string>(DEFAULT_PAGE_ID);
  const activePageIdRef = useRef(activePageId);
  activePageIdRef.current = activePageId;
  const [elementsPanelOpen, setElementsPanelOpen] = useState(false);
  const [zoomPopoverOpen, setZoomPopoverOpen] = useState(false);
  const zoomGroupId = useId();
  const elementsPanelId = useId();
  const zoomRegionRef = useRef<HTMLDivElement>(null);
  const zoomTriggerRef = useRef<HTMLButtonElement>(null);
  const elementsTriggerRef = useRef<HTMLButtonElement>(null);

  // Smooth rounded pencil tool state
  const [pencilColor, setPencilColor] = useState<string>('#2563eb');
  const [pencilWidth, setPencilWidth] = useState<number>(5);
  const [liveStrokePath, setLiveStrokePath] = useState<string | null>(null);
  const activeStrokePointsRef = useRef<Point2D[]>([]);
  const strokeRafRef = useRef<number | null>(null);

  // Popover form states
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [browserUrlInput, setBrowserUrlInput] = useState('');
  const [browserTitleInput, setBrowserTitleInput] = useState('');
  const [browserCompactMode, setBrowserCompactMode] = useState(false);
  const [browserError, setBrowserError] = useState<string | null>(null);
  const [youtubeUrlInput, setYoutubeUrlInput] = useState('');
  const [youtubeTitleInput, setYoutubeTitleInput] = useState('');
  const [youtubeError, setYoutubeError] = useState<string | null>(null);
  const [loadingPreviewIds, setLoadingPreviewIds] = useState<Set<string>>(() => new Set());


  // Search bar state
  const [searchOpen, setSearchOpen] = useState(false);
  const [backgroundPickerOpen, setBackgroundPickerOpen] = useState(false);
  const handleBackgroundPickerOpenChange = useCallback((open: boolean) => {
    setBackgroundPickerOpen(open);
    if (open) setSearchOpen(false);
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Undo / Redo history
  const [past, setPast] = useState<Record<string, WhiteboardItemRecord>[]>([]);
  const [future, setFuture] = useState<Record<string, WhiteboardItemRecord>[]>([]);

  const rootRef = useRef<HTMLDivElement>(null);
  const pendingLinkRequests = useRef(new Map<string, AbortController>());
  const canvasRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const editingTextIdRef = useRef<string | null>(editingTextId);
  editingTextIdRef.current = editingTextId;
  const itemDomRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const selectionOverlayDomRef = useRef<HTMLDivElement>(null);
  const dragRafRef = useRef<number | null>(null);
  const panRafRef = useRef<number | null>(null);
  const pendingPanRef = useRef<{ x: number; y: number } | null>(null);
  const [isDraggingItem, setIsDraggingItem] = useState(false);
  const [canvasSize, setCanvasSize] = useState({ width: 1200, height: 800 });
  const compactControls = canvasSize.width < 840;
  const selectionToolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarWidth, setToolbarWidth] = useState(260);
  const [liveRotateAngle, setLiveRotateAngle] = useState<number | null>(null);
  const lockedToolbarAnchorRef = useRef<{
    itemId: string;
    viewportKey: string;
    boxKey: string;
    anchor: {
      left: number;
      top: number;
      placement: 'above' | 'below' | 'clamped';
      caretOffsetX: number;
      tooltipSide: 'top' | 'bottom';
    };
  } | null>(null);

  const dragRef = useRef<{
    mode: 'pan' | 'move' | 'resize' | 'rotate' | 'draw' | 'marquee' | 'arrow-create' | 'arrow-handle';
    resizeDir?: 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';
    arrowHandle?: 'start' | 'end' | 'curve';
    arrowHandleGrabOffset?: Point2D;
    origArrowData?: WhiteboardArrowData;
    liveArrowData?: WhiteboardArrowData;
    hasConnectedArrows?: boolean;
    itemId?: string;
    groupItems?: Array<{
      id: string;
      origX: number;
      origY: number;
      width: number;
      height: number;
      rotation: number;
    }>;
    groupOrigBounds?: WorldRect;
    liveDeltaX?: number;
    liveDeltaY?: number;
    marqueeStartWorldX?: number;
    marqueeStartWorldY?: number;
    marqueeBaseIds?: Set<string>;
    pointerId?: number;
    captured?: boolean;
    wasSelectedBeforeDown?: boolean;
    wasEditingBeforeDown?: boolean;
    startClientX: number;
    startClientY: number;
    origVpX: number;
    origVpY: number;
    origItemX: number;
    origItemY: number;
    origW: number;
    origH: number;
    origRotation: number;
    liveX: number;
    liveY: number;
    liveW: number;
    liveH: number;
    liveRotation?: number;
    rotateStartAngleRad?: number;
    rotateCenterWorldX?: number;
    rotateCenterWorldY?: number;
    snapshotBeforeDrag?: Record<string, WhiteboardItemRecord>;
    moved: boolean;
  } | null>(null);

  const canEdit = !readOnly;
  const themePreset = useMemo(() => getCanvasThemePreset(theme), [theme]);

  useEffect(() => {
    const requests = pendingLinkRequests.current;
    return () => {
      for (const request of requests.values()) request.abort();
      requests.clear();
      if (dragRafRef.current !== null) window.cancelAnimationFrame(dragRafRef.current);
      if (panRafRef.current !== null) window.cancelAnimationFrame(panRafRef.current);
      if (strokeRafRef.current !== null) window.cancelAnimationFrame(strokeRafRef.current);
      if (viewportTransformTimerRef.current !== null) {
        window.clearTimeout(viewportTransformTimerRef.current);
        viewportTransformTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!readOnly) return;
    for (const request of pendingLinkRequests.current.values()) request.abort();
    setTool('select');
    setEditingTextId(null);
    setActivePopover(null);
  }, [readOnly]);

  // Pause GIF animations while panning/zooming, resuming cleanly 180ms after motion settles
  useEffect(() => {
    if (!hasMountedViewportRef.current) {
      hasMountedViewportRef.current = true;
      return;
    }
    setIsViewportTransforming(true);
    if (viewportTransformTimerRef.current !== null) {
      window.clearTimeout(viewportTransformTimerRef.current);
    }
    viewportTransformTimerRef.current = window.setTimeout(() => {
      viewportTransformTimerRef.current = null;
      setIsViewportTransforming(false);
    }, 180);
  }, [viewport.x, viewport.y, viewport.zoom]);

  useEffect(() => {
    if (tool !== 'arrow') {
      setArrowHoverSnap(null);
    }
  }, [tool]);

  // Multi-board page computation (backward-compatible with boards lacking page records)
  const boardPages = useMemo<WhiteboardPageInfo[]>(() => {
    const all = Object.values(items);
    const explicitPages = all
      .filter((it) => it.kind === 'page')
      .sort((a, b) => (a.pageOrder ?? 0) - (b.pageOrder ?? 0) || a.updatedAtMs - b.updatedAtMs);

    const pageDefs =
      explicitPages.length > 0
        ? explicitPages.map((p, idx) => ({
            id: p.id,
            title: p.title || `Board ${idx + 1}`,
            order: p.pageOrder ?? idx,
          }))
        : [{ id: DEFAULT_PAGE_ID, title: 'Board 1', order: 0 }];

    const primaryPageId = pageDefs[0].id;
    const validIds = new Set(pageDefs.map((p) => p.id));
    const bucket = new Map<string, WhiteboardItemRecord[]>();
    for (const def of pageDefs) bucket.set(def.id, []);

    for (const item of all) {
      if (item.kind === 'page') continue;
      const pid = item.pageId && validIds.has(item.pageId) ? item.pageId : primaryPageId;
      bucket.get(pid)?.push(item);
    }

    return pageDefs.map((def) => ({
      ...def,
      items: bucket.get(def.id) || [],
    }));
  }, [items]);

  // Keep activePageId valid when pages change remotely
  useEffect(() => {
    if (boardPages.length === 0) return;
    if (!boardPages.some((p) => p.id === activePageId)) {
      setActivePageId(boardPages[0].id);
    }
  }, [activePageId, boardPages]);

  const activePageItems = useMemo(() => {
    const page = boardPages.find((p) => p.id === activePageId) || boardPages[0];
    return page ? page.items : [];
  }, [activePageId, boardPages]);

  const getItemsForPage = useCallback((targetPageId: string): WhiteboardItemRecord[] => {
    const all = Object.values(itemsRef.current);
    const explicitPages = all
      .filter((it) => it.kind === 'page')
      .sort((a, b) => (a.pageOrder ?? 0) - (b.pageOrder ?? 0) || a.updatedAtMs - b.updatedAtMs);
    const primaryId = explicitPages[0]?.id ?? DEFAULT_PAGE_ID;
    const validIds = new Set(
      explicitPages.length > 0 ? explicitPages.map((p) => p.id) : [DEFAULT_PAGE_ID]
    );
    return all.filter((item) => {
      if (item.kind === 'page') return false;
      const pid = item.pageId && validIds.has(item.pageId) ? item.pageId : primaryId;
      return pid === targetPageId;
    });
  }, []);

  // Highest zIndex helper scoped to active page
  const getNextZIndex = useCallback(() => {
    let max = 1;
    for (const item of getItemsForPage(activePageIdRef.current)) {
      if (item.zIndex > max) max = item.zIndex;
    }
    return max + 1;
  }, [getItemsForPage]);

  const pushUndoSnapshot = useCallback((snapshot?: Record<string, WhiteboardItemRecord>) => {
    const snap = snapshot ?? itemsRef.current;
    setPast((prev) => [...prev.slice(-39), snap]);
    setFuture([]);
  }, []);

  // Compute current canvas viewport center in world coordinates
  const getViewportCenterWorld = useCallback(() => {
    const el = canvasRef.current;
    const rect = el ? el.getBoundingClientRect() : { width: 1000, height: 680 };
    const vp = viewportRef.current;
    return {
      x: (rect.width / 2 - vp.x) / vp.zoom,
      y: (rect.height / 2 - vp.y) / vp.zoom,
    };
  }, []);

  // Fit all items on the active (or specified) board nicely in view
  const fitToView = useCallback(
    (targetPageId?: string) => {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const list = getItemsForPage(targetPageId ?? activePageIdRef.current);
      if (list.length === 0) {
        setViewport({ x: rect.width * 0.12, y: rect.height * 0.14, zoom: 1 });
        return;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const item of list) {
        minX = Math.min(minX, item.x);
        minY = Math.min(minY, item.y);
        maxX = Math.max(maxX, item.x + item.width);
        maxY = Math.max(maxY, item.y + item.height);
      }
      const padding = 96;
      const contentW = Math.max(240, maxX - minX);
      const contentH = Math.max(180, maxY - minY);
      const scaleX = (rect.width - padding * 2) / contentW;
      const scaleY = (rect.height - padding * 2) / contentH;
      const zoom = Math.max(0.35, Math.min(1.15, Math.min(scaleX, scaleY)));
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      setViewport({
        zoom,
        x: rect.width / 2 - cx * zoom,
        y: rect.height / 2 - cy * zoom,
      });
    },
    [getItemsForPage]
  );

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => fitToView());
    return () => window.cancelAnimationFrame(frame);
  }, [fitToView]);
  // Multi-board page actions
  const handleSelectPage = useCallback(
    (pageId: string) => {
      if (pageId === activePageIdRef.current) return;
      setActivePageId(pageId);
      setSelectedId(null);
      setEditingTextId(null);
      setInteractiveEmbedId(null);
      setActivePopover(null);
      window.requestAnimationFrame(() => fitToView(pageId));
    },
    [fitToView]
  );

  const handleCreatePage = useCallback(() => {
    if (!canEdit) return;
    pushUndoSnapshot();
    const now = Date.now();
    const existingPages = Object.values(itemsRef.current).filter((it) => it.kind === 'page');
    const batchUpserts: WhiteboardItemRecord[] = [];

    if (existingPages.length === 0) {
      batchUpserts.push({
        id: DEFAULT_PAGE_ID,
        kind: 'page',
        title: 'Board 1',
        pageOrder: 0,
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        zIndex: 0,
        updatedBy: actorId,
        updatedAtMs: now,
      });
    }

    const nextOrder =
      existingPages.length > 0
        ? Math.max(...existingPages.map((p) => p.pageOrder ?? 0)) + 1
        : 1;
    const nextNumber = Math.max(boardPages.length + 1, nextOrder + 1);
    const newPageId = createId('page');
    const newPage: WhiteboardItemRecord = {
      id: newPageId,
      kind: 'page',
      title: `Board ${nextNumber}`,
      pageOrder: nextOrder,
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      zIndex: 0,
      updatedBy: actorId,
      updatedAtMs: now + 1,
    };
    batchUpserts.push(newPage);

    setItems((prev) => {
      const next = { ...prev };
      for (const rec of batchUpserts) next[rec.id] = rec;
      return next;
    });
    setActivePageId(newPageId);
    setSelectedId(null);
    setEditingTextId(null);
    setInteractiveEmbedId(null);
    window.requestAnimationFrame(() => fitToView(newPageId));
  }, [boardPages.length, canEdit, fitToView, pushUndoSnapshot, actorId]);

  const handleRenamePage = useCallback(
    (pageId: string, nextTitle: string) => {
      if (!canEdit) return;
      const clean = nextTitle.trim().slice(0, 40);
      if (!clean) return;
      pushUndoSnapshot();
      const existing = itemsRef.current[pageId];
      const updated: WhiteboardItemRecord = existing
        ? {
            ...existing,
            title: clean,
            updatedBy: actorId,
            updatedAtMs: Date.now(),
          }
        : {
            id: pageId,
            kind: 'page',
            title: clean,
            pageOrder: 0,
            x: 0,
            y: 0,
            width: 100,
            height: 100,
            zIndex: 0,
            updatedBy: actorId,
            updatedAtMs: Date.now(),
          };
      setItems((prev) => ({ ...prev, [updated.id]: updated }));
    },
    [canEdit, pushUndoSnapshot, actorId]
  );

  const handleDuplicatePage = useCallback(
    (sourcePageId: string) => {
      if (!canEdit) return;
      const sourcePage = boardPages.find((p) => p.id === sourcePageId);
      if (!sourcePage) return;
      pushUndoSnapshot();
      const now = Date.now();
      const existingPages = Object.values(itemsRef.current).filter((it) => it.kind === 'page');
      const batchUpserts: WhiteboardItemRecord[] = [];

      if (existingPages.length === 0) {
        batchUpserts.push({
          id: DEFAULT_PAGE_ID,
          kind: 'page',
          title: sourcePage.title,
          pageOrder: 0,
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          zIndex: 0,
          updatedBy: actorId,
          updatedAtMs: now,
        });
      }

      const nextOrder =
        existingPages.length > 0
          ? Math.max(...existingPages.map((p) => p.pageOrder ?? 0)) + 1
          : 1;
      const newPageId = createId('page');
      batchUpserts.push({
        id: newPageId,
        kind: 'page',
        title: `${sourcePage.title.slice(0, 32)} Copy`,
        pageOrder: nextOrder,
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        zIndex: 0,
        updatedBy: actorId,
        updatedAtMs: now + 1,
      });

      const idRemap = new Map<string, string>();
      for (const srcItem of sourcePage.items) {
        idRemap.set(srcItem.id, createId('item'));
      }

      for (const srcItem of sourcePage.items) {
        const cloneId = idRemap.get(srcItem.id) || createId('item');
        const clonedArrowData: WhiteboardArrowData | undefined = srcItem.arrowData
          ? {
              ...srcItem.arrowData,
              startBinding:
                srcItem.arrowData.startBinding &&
                idRemap.has(srcItem.arrowData.startBinding.itemId)
                  ? {
                      ...srcItem.arrowData.startBinding,
                      itemId: idRemap.get(srcItem.arrowData.startBinding.itemId)!,
                    }
                  : undefined,
              endBinding:
                srcItem.arrowData.endBinding &&
                idRemap.has(srcItem.arrowData.endBinding.itemId)
                  ? {
                      ...srcItem.arrowData.endBinding,
                      itemId: idRemap.get(srcItem.arrowData.endBinding.itemId)!,
                    }
                  : undefined,
            }
          : undefined;
        batchUpserts.push({
          ...srcItem,
          id: cloneId,
          pageId: newPageId,
          widgetData: srcItem.widgetData
            ? (JSON.parse(JSON.stringify(srcItem.widgetData)) as WhiteboardWidgetData)
            : undefined,
          arrowData: clonedArrowData,
          updatedBy: actorId,
          updatedAtMs: now + 2,
        });
      }

      setItems((prev) => {
        const next = { ...prev };
        for (const rec of batchUpserts) next[rec.id] = rec;
        return next;
      });
      setActivePageId(newPageId);
      setSelectedId(null);
      setEditingTextId(null);
      window.requestAnimationFrame(() => fitToView(newPageId));
    },
    [boardPages, canEdit, fitToView, pushUndoSnapshot, actorId]
  );

  const handleDeletePage = useCallback(
    (targetPageId: string) => {
      if (!canEdit || boardPages.length <= 1) return;
      const targetPage = boardPages.find((p) => p.id === targetPageId);
      if (!targetPage) return;
      pushUndoSnapshot();

      const idsToDelete: string[] = [];
      if (itemsRef.current[targetPageId]) idsToDelete.push(targetPageId);
      for (const item of targetPage.items) {
        idsToDelete.push(item.id);
      }

      const fallbackPage = boardPages.find((p) => p.id !== targetPageId);
      setItems((prev) => {
        const next = { ...prev };
        for (const id of idsToDelete) delete next[id];
        return next;
      });
      if (fallbackPage) {
        setActivePageId(fallbackPage.id);
        window.requestAnimationFrame(() => fitToView(fallbackPage.id));
      }
      setSelectedId(null);
      setEditingTextId(null);
      setInteractiveEmbedId(null);
      if (idsToDelete.length > 0) {
      }
    },
    [boardPages, canEdit, fitToView, pushUndoSnapshot]
  );

  const handleReorderPages = useCallback(
    (orderedPageIds: string[]) => {
      if (!canEdit || orderedPageIds.length <= 1) return;
      pushUndoSnapshot();
      const now = Date.now();
      const changed: WhiteboardItemRecord[] = [];
      orderedPageIds.forEach((pageId, idx) => {
        const existing = itemsRef.current[pageId];
        if (existing && existing.kind === 'page') {
          if (existing.pageOrder !== idx) {
            changed.push({
              ...existing,
              pageOrder: idx,
              updatedBy: actorId,
              updatedAtMs: now + idx,
            });
          }
        } else {
          const fallbackMeta = boardPages.find((p) => p.id === pageId);
          changed.push({
            id: pageId,
            kind: 'page',
            title: fallbackMeta?.title || `Board ${idx + 1}`,
            pageOrder: idx,
            x: 0,
            y: 0,
            width: 100,
            height: 100,
            zIndex: 0,
            updatedBy: actorId,
            updatedAtMs: now + idx,
          });
        }
      });

      if (changed.length === 0) return;
      setItems((prev) => {
        const next = { ...prev };
        for (const rec of changed) next[rec.id] = rec;
        return next;
      });
    },
    [boardPages, canEdit, pushUndoSnapshot, actorId]
  );

  // CRUD helpers for whiteboard items
  const addItem = useCallback(
    (
      partial: Omit<WhiteboardItemRecord, 'id' | 'zIndex' | 'updatedBy' | 'updatedAtMs'>,
      options?: { autoSelect?: boolean }
    ) => {
      if (!canEdit) return null;
      pushUndoSnapshot();
      const id = createId('item');
      const nextItem: WhiteboardItemRecord = {
        ...partial,
        pageId: partial.pageId || activePageIdRef.current,
        id,
        zIndex: getNextZIndex(),
        updatedBy: actorId,
        updatedAtMs: Date.now(),
      };
      setItems((prev) => ({ ...prev, [id]: nextItem }));
      if (options?.autoSelect !== false) {
        setSelectedId(id);
        if (nextItem.kind === 'text' || nextItem.kind === 'sticky') {
          setEditingTextId(id);
        }
      }
      return nextItem;
    },
    [canEdit, getNextZIndex, pushUndoSnapshot, actorId]
  );

  const updateItem = useCallback(
    (
      itemId: string,
      patch: Partial<WhiteboardItemRecord>,
      options?: { recordUndo?: boolean }
    ) => {
      if (!canEdit) return;
      const existing = itemsRef.current[itemId];
      if (!existing) return;
      if (options?.recordUndo) {
        pushUndoSnapshot();
      }
      const updated: WhiteboardItemRecord = {
        ...existing,
        ...patch,
        updatedBy: actorId,
        updatedAtMs: Date.now(),
      };
      setItems((prev) => ({ ...prev, [itemId]: updated }));
    },
    [canEdit, pushUndoSnapshot, actorId]
  );

  const detachArrowsBoundTo = useCallback(
    (deletedIds: Set<string>, sourceMap: Record<string, WhiteboardItemRecord>, now: number) => {
      const detached: WhiteboardItemRecord[] = [];
      for (const rec of Object.values(sourceMap)) {
        if (deletedIds.has(rec.id) || rec.kind !== 'arrow' || !rec.arrowData) continue;
        const startBoundDeleted = Boolean(
          rec.arrowData.startBinding && deletedIds.has(rec.arrowData.startBinding.itemId)
        );
        const endBoundDeleted = Boolean(
          rec.arrowData.endBinding && deletedIds.has(rec.arrowData.endBinding.itemId)
        );
        if (!startBoundDeleted && !endBoundDeleted) continue;

        const { start, end } = resolveArrowEndpoints(rec.arrowData, sourceMap);
        const nextArrowData: WhiteboardArrowData = {
          ...rec.arrowData,
          startX: start.x,
          startY: start.y,
          endX: end.x,
          endY: end.y,
          startBinding: startBoundDeleted ? undefined : rec.arrowData.startBinding,
          endBinding: endBoundDeleted ? undefined : rec.arrowData.endBinding,
        };
        const geom = computeArrowGeometry(nextArrowData, sourceMap);
        detached.push({
          ...rec,
          x: geom.bounds.x,
          y: geom.bounds.y,
          width: geom.bounds.width,
          height: geom.bounds.height,
          arrowData: nextArrowData,
          updatedBy: actorId,
          updatedAtMs: now,
        });
      }
      return detached;
    },
    [actorId]
  );

  const deleteItem = useCallback(
    (itemId: string) => {
      if (!canEdit || !itemsRef.current[itemId]) return;
      pushUndoSnapshot();
      const now = Date.now();
      const detached = detachArrowsBoundTo(new Set([itemId]), itemsRef.current, now);
      setItems((prev) => {
        const next = { ...prev };
        delete next[itemId];
        for (const arrow of detached) next[arrow.id] = arrow;
        return next;
      });
      setSelectedId((curr) => (curr === itemId ? null : curr));
      setEditingTextId((curr) => (curr === itemId ? null : curr));
      setInteractiveEmbedId((curr) => (curr === itemId ? null : curr));
    },
    [canEdit, detachArrowsBoundTo, pushUndoSnapshot]
  );

  const duplicateItem = useCallback(
    (itemId: string) => {
      const source = itemsRef.current[itemId];
      if (!source || !canEdit) return;
      const { id: _oldId, zIndex: _oldZ, updatedBy: _u, updatedAtMs: _t, ...rest } = source;
      if (source.kind === 'arrow' && source.arrowData) {
        const { start, end } = resolveArrowEndpoints(source.arrowData, itemsRef.current);
        const nextArrowData: WhiteboardArrowData = {
          ...source.arrowData,
          startX: Math.round((start.x + 28) * 10) / 10,
          startY: Math.round((start.y + 28) * 10) / 10,
          endX: Math.round((end.x + 28) * 10) / 10,
          endY: Math.round((end.y + 28) * 10) / 10,
          startBinding: undefined,
          endBinding: undefined,
        };
        const geom = computeArrowGeometry(nextArrowData, itemsRef.current);
        addItem({
          ...rest,
          x: geom.bounds.x,
          y: geom.bounds.y,
          width: geom.bounds.width,
          height: geom.bounds.height,
          arrowData: nextArrowData,
        });
        return;
      }
      addItem({
        ...rest,
        x: source.x + 28,
        y: source.y + 28,
        widgetData: source.widgetData
          ? (JSON.parse(JSON.stringify(source.widgetData)) as WhiteboardWidgetData)
          : undefined,
      });
    },
    [addItem, canEdit]
  );

  const deleteSelectedItems = useCallback(() => {
    if (!canEdit) return;
    const ids = Array.from(selectedIdsRef.current).filter((id) => Boolean(itemsRef.current[id]));
    if (ids.length === 0) return;
    pushUndoSnapshot();
    const now = Date.now();
    const detached = detachArrowsBoundTo(new Set(ids), itemsRef.current, now);
    setItems((prev) => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      for (const arrow of detached) next[arrow.id] = arrow;
      return next;
    });
    setSelectedIds(new Set());
    setEditingTextId((curr) => (curr && ids.includes(curr) ? null : curr));
    setInteractiveEmbedId((curr) => (curr && ids.includes(curr) ? null : curr));
  }, [canEdit, detachArrowsBoundTo, pushUndoSnapshot]);

  const duplicateSelectedItems = useCallback(() => {
    if (!canEdit) return;
    const sources = Array.from(selectedIdsRef.current)
      .map((id) => itemsRef.current[id])
      .filter((it): it is WhiteboardItemRecord => Boolean(it && it.kind !== 'page'));
    if (sources.length === 0) return;
    pushUndoSnapshot();
    const now = Date.now();
    let nextZ = getNextZIndex();
    const idRemap = new Map<string, string>();
    for (const src of sources) {
      idRemap.set(src.id, createId('item'));
    }

    const clones: WhiteboardItemRecord[] = sources.map((src, idx) => {
      const { id: _oldId, zIndex: _oldZ, updatedBy: _u, updatedAtMs: _t, ...rest } = src;
      const newId = idRemap.get(src.id) || createId('item');
      if (src.kind === 'arrow' && src.arrowData) {
        const { start, end } = resolveArrowEndpoints(src.arrowData, itemsRef.current);
        const nextArrowData: WhiteboardArrowData = {
          ...src.arrowData,
          startX: Math.round((start.x + 28) * 10) / 10,
          startY: Math.round((start.y + 28) * 10) / 10,
          endX: Math.round((end.x + 28) * 10) / 10,
          endY: Math.round((end.y + 28) * 10) / 10,
          startBinding:
            src.arrowData.startBinding && idRemap.has(src.arrowData.startBinding.itemId)
              ? {
                  ...src.arrowData.startBinding,
                  itemId: idRemap.get(src.arrowData.startBinding.itemId)!,
                }
              : undefined,
          endBinding:
            src.arrowData.endBinding && idRemap.has(src.arrowData.endBinding.itemId)
              ? {
                  ...src.arrowData.endBinding,
                  itemId: idRemap.get(src.arrowData.endBinding.itemId)!,
                }
              : undefined,
        };
        const geom = computeArrowGeometry(nextArrowData, itemsRef.current);
        return {
          ...rest,
          id: newId,
          pageId: src.pageId || activePageIdRef.current,
          x: geom.bounds.x,
          y: geom.bounds.y,
          width: geom.bounds.width,
          height: geom.bounds.height,
          zIndex: nextZ++,
          arrowData: nextArrowData,
          updatedBy: actorId,
          updatedAtMs: now + idx,
        };
      }
      return {
        ...rest,
        id: newId,
        pageId: src.pageId || activePageIdRef.current,
        x: src.x + 28,
        y: src.y + 28,
        zIndex: nextZ++,
        widgetData: src.widgetData
          ? (JSON.parse(JSON.stringify(src.widgetData)) as WhiteboardWidgetData)
          : undefined,
        updatedBy: actorId,
        updatedAtMs: now + idx,
      };
    });
    setItems((prev) => {
      const next = { ...prev };
      for (const c of clones) next[c.id] = c;
      return next;
    });
    setSelectedIds(new Set(clones.map((c) => c.id)));
  }, [canEdit, getNextZIndex, pushUndoSnapshot, actorId]);

  const handleUndo = useCallback(() => {
    if (!canEdit || past.length === 0) return;
    const previous = past[past.length - 1];
    const current = itemsRef.current;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [current, ...f.slice(0, 39)]);
    setItems(previous);

  }, [canEdit, past]);

  const handleRedo = useCallback(() => {
    if (!canEdit || future.length === 0) return;
    const nextState = future[0];
    const current = itemsRef.current;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-39), current]);
    setItems(nextState);

  }, [canEdit, future]);

  // Quick creation actions
  const handleAddText = useCallback(() => {
    const center = getViewportCenterWorld();
    const jitter = (Math.random() - 0.5) * 36;
    addItem({
      kind: 'text',
      x: Math.round(center.x - 140 + jitter),
      y: Math.round(center.y - 44 + jitter),
      width: 280,
      height: 88,
      text: 'Type your note here…',
      fontSize: 'md',
      fontWeight: 'normal',
      textAlign: 'left',
      color: themePreset.mode === 'dark' ? '#f8fafc' : '#0f172a',
    });
    setActivePopover(null);
  }, [addItem, getViewportCenterWorld, themePreset.mode]);

  const handleAddSticky = useCallback(
    (bgHex?: string) => {
      const center = getViewportCenterWorld();
      const jitter = (Math.random() - 0.5) * 44;
      const palette = bgHex
        ? getStickyPalette(bgHex)
        : STICKY_NOTE_COLORS[Object.keys(itemsRef.current).length % STICKY_NOTE_COLORS.length];
      addItem({
        kind: 'sticky',
        x: Math.round(center.x - 115 + jitter),
        y: Math.round(center.y - 95 + jitter),
        width: 230,
        height: 190,
        color: palette.bg,
        text: '',
      });
      setActivePopover(null);
    },
    [addItem, getViewportCenterWorld]
  );

  const handleAddSticker = useCallback(
    (stickerId: string) => {
      const def = getStickerById(stickerId);
      if (!def) return;
      const center = getViewportCenterWorld();
      const jitter = (Math.random() - 0.5) * 48;
      addItem({
        kind: 'sticker',
        x: Math.round(center.x - def.defaultWidth / 2 + jitter),
        y: Math.round(center.y - def.defaultHeight / 2 + jitter),
        width: def.defaultWidth,
        height: def.defaultHeight,
        stickerId: def.id,
        rotation: Math.round((Math.random() - 0.5) * 10),
      });
      setTool('select');
      setActivePopover(null);
    },
    [addItem, getViewportCenterWorld]
  );

  const handleAddOnlineSticker = useCallback(
    (sticker: OnlineStickerItem) => {
      const center = getViewportCenterWorld();
      const jitter = (Math.random() - 0.5) * 44;
      const size = 84;
      addItem({
        kind: 'sticker',
        x: Math.round(center.x - size / 2 + jitter),
        y: Math.round(center.y - size / 2 + jitter),
        width: size,
        height: size,
        stickerIcon: sticker.iconId,
        title: sticker.label,
        rotation: 0,
      });
      setTool('select');
      setActivePopover(null);
    },
    [addItem, getViewportCenterWorld]
  );

  const handleAddGif = useCallback(
    (gif: {
      giphyId?: string;
      url?: string;
      stillUrl?: string;
      mediaUrl?: string;
      title: string;
      width: number;
      height: number;
    }) => {
      const center = getViewportCenterWorld();
      const jitter = (Math.random() - 0.5) * 44;
      const w = Math.max(120, Math.min(480, Math.round(gif.width || 240)));
      const h = Math.max(96, Math.min(420, Math.round(gif.height || 180)));
      addItem({
        kind: 'gif',
        x: Math.round(center.x - w / 2 + jitter),
        y: Math.round(center.y - h / 2 + jitter),
        width: w,
        height: h,
        ...(gif.giphyId
          ? { giphyId: gif.giphyId }
          : { url: gif.url, stillUrl: gif.stillUrl, mediaUrl: gif.mediaUrl }),
        title: gif.title.slice(0, 120) || 'GIF',
        paused: false,
      });
      setTool('select');
      setActivePopover(null);
    },
    [addItem, getViewportCenterWorld]
  );

  const handleAddShape = useCallback(
    (shapeType: WhiteboardShapeType) => {
      const def = SHAPE_OPTIONS.find((s) => s.type === shapeType) || SHAPE_OPTIONS[0];
      const center = getViewportCenterWorld();
      const jitter = (Math.random() - 0.5) * 40;
      addItem({
        kind: 'shape',
        shapeType,
        x: Math.round(center.x - def.defaultW / 2 + jitter),
        y: Math.round(center.y - def.defaultH / 2 + jitter),
        width: def.defaultW,
        height: def.defaultH,
        fillColor: themePreset.mode === 'dark' ? '#1e293b' : '#e0e7ff',
        strokeColor: '#4f46e5',
        strokeWidth: 2.5,
        text: '',
      });
      setTool('select');
      setActivePopover(null);
    },
    [addItem, getViewportCenterWorld, themePreset.mode]
  );

  const handleAddWidget = useCallback(
    (widgetType: WhiteboardWidgetType) => {
      const def = WIDGET_CATALOG.find((w) => w.type === widgetType) || WIDGET_CATALOG[0];
      const center = getViewportCenterWorld();
      const jitter = (Math.random() - 0.5) * 32;
      addItem({
        kind: 'widget',
        widgetType,
        widgetData: createDefaultWidgetData(widgetType),
        x: Math.round(center.x - def.defaultW / 2 + jitter),
        y: Math.round(center.y - def.defaultH / 2 + jitter),
        width: def.defaultW,
        height: def.defaultH,
        title: def.label,
      });
      setTool('select');
      setActivePopover(null);
    },
    [addItem, getViewportCenterWorld]
  );

  // Shared normalized layer commit: assigns contiguous zIndex 1..N (bottom -> top)
  const commitNormalizedLayerOrder = useCallback(
    (orderedAsc: WhiteboardItemRecord[]) => {
      if (!canEdit || orderedAsc.length === 0) return;
      const now = Date.now();
      const changed: WhiteboardItemRecord[] = [];
      orderedAsc.forEach((it, index) => {
        const nextZ = index + 1;
        if (it.zIndex !== nextZ) {
          changed.push({ ...it, zIndex: nextZ, updatedBy: actorId, updatedAtMs: now });
        }
      });
      if (changed.length === 0) return;

      pushUndoSnapshot();
      const nextRef = { ...itemsRef.current };
      for (const rec of changed) nextRef[rec.id] = rec;
      itemsRef.current = nextRef;

      setItems((prev) => {
        const next = { ...prev };
        for (const rec of changed) next[rec.id] = rec;
        return next;
      });
    },
    [canEdit, pushUndoSnapshot, actorId]
  );

  // Layer ordering helpers for Elements Panel, floating toolbar, and keyboard shortcuts
  const handleMoveLayerStep = useCallback(
    (itemId: string, direction: 'up' | 'down') => {
      if (!canEdit) return;
      const orderedAsc = [...getItemsForPage(activePageIdRef.current)].sort(
        compareWhiteboardLayerAsc
      );
      const idx = orderedAsc.findIndex((it) => it.id === itemId);
      if (idx === -1) return;
      const swapIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (swapIdx < 0 || swapIdx >= orderedAsc.length) return;

      const reordered = [...orderedAsc];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved);
      commitNormalizedLayerOrder(reordered);
    },
    [canEdit, commitNormalizedLayerOrder, getItemsForPage]
  );

  const handleBringToFront = useCallback(
    (itemId: string) => {
      if (!canEdit) return;
      const orderedAsc = [...getItemsForPage(activePageIdRef.current)].sort(
        compareWhiteboardLayerAsc
      );
      const idx = orderedAsc.findIndex((it) => it.id === itemId);
      if (idx === -1 || idx === orderedAsc.length - 1) return;
      const target = orderedAsc[idx];
      const rest = orderedAsc.filter((it) => it.id !== itemId);
      commitNormalizedLayerOrder([...rest, target]);
    },
    [canEdit, commitNormalizedLayerOrder, getItemsForPage]
  );

  const handleSendToBack = useCallback(
    (itemId: string) => {
      if (!canEdit) return;
      const orderedAsc = [...getItemsForPage(activePageIdRef.current)].sort(
        compareWhiteboardLayerAsc
      );
      const idx = orderedAsc.findIndex((it) => it.id === itemId);
      if (idx <= 0) return;
      const target = orderedAsc[idx];
      const rest = orderedAsc.filter((it) => it.id !== itemId);
      commitNormalizedLayerOrder([target, ...rest]);
    },
    [canEdit, commitNormalizedLayerOrder, getItemsForPage]
  );

  const handleReorderLayers = useCallback(
    (orderedIdsTopToBottom: string[]) => {
      if (!canEdit || orderedIdsTopToBottom.length <= 1) return;
      const pageItems = [...getItemsForPage(activePageIdRef.current)].sort(
        compareWhiteboardLayerAsc
      );
      const byId = new Map(pageItems.map((it) => [it.id, it]));
      const seen = new Set<string>();
      const orderedBottomToTop: WhiteboardItemRecord[] = [];
      for (const id of [...orderedIdsTopToBottom].reverse()) {
        const rec = byId.get(id);
        if (rec && !seen.has(id)) {
          seen.add(id);
          orderedBottomToTop.push(rec);
        }
      }
      // Preserve any concurrent page item not included in the incoming ID list
      for (const rec of pageItems) {
        if (!seen.has(rec.id)) {
          orderedBottomToTop.push(rec);
        }
      }
      if (orderedBottomToTop.length <= 1) return;
      commitNormalizedLayerOrder(orderedBottomToTop);
    },
    [canEdit, commitNormalizedLayerOrder, getItemsForPage]
  );

  const fetchAndApplyLinkPreview = useCallback(
    async (itemId: string, targetUrl: string, keepCustomTitle = false) => {
      if (!media?.resolveLinkPreview) return;
      const requests = pendingLinkRequests.current;
      requests.get(itemId)?.abort();
      const request = new AbortController();
      requests.set(itemId, request);
      setLoadingPreviewIds((prev) => new Set(prev).add(itemId));

      try {
        const preview = await media.resolveLinkPreview(targetUrl, request.signal);
        if (request.signal.aborted || !preview || itemsRef.current[itemId]?.url !== targetUrl) return;

        const patch: Partial<WhiteboardItemRecord> = {};
        if (!keepCustomTitle && preview.title) {
          patch.title = preview.title;
        }
        if (preview.siteName) {
          patch.siteName = preview.siteName;
        }
        if (preview.description) {
          patch.text = preview.description;
        }
        if (preview.thumbnailUrl) {
          patch.thumbnailUrl = preview.thumbnailUrl;
        }
        if (preview.faviconUrl) {
          patch.faviconUrl = preview.faviconUrl;
        }

        if (Object.keys(patch).length > 0) {
          updateItem(itemId, patch);
        }
      } catch {
        // Fallback icon & hostname already visible on card
      } finally {
        if (requests.get(itemId) === request) {
          requests.delete(itemId);
          setLoadingPreviewIds((prev) => {
            const next = new Set(prev);
            next.delete(itemId);
            return next;
          });
        }
      }
    },
    [media, updateItem]
  );

  const handleCreateBrowserCard = (e: FormEvent) => {
    e.preventDefault();
    const safeUrl = sanitizeBoardUrl(browserUrlInput);
    if (!safeUrl) {
      setBrowserError('Please enter a valid web address (e.g. https://wikipedia.org).');
      return;
    }
    const ytId = extractYouTubeVideoId(safeUrl);
    const center = getViewportCenterWorld();

    if (ytId) {
      addItem({
        kind: 'youtube',
        x: Math.round(center.x - 240),
        y: Math.round(center.y - 160),
        width: 480,
        height: 316,
        url: safeUrl,
        videoId: ytId,
        title: browserTitleInput.trim() || 'YouTube Video',
      });
    } else {
      const hostLabel = getHostnameLabel(safeUrl);
      const customTitle = browserTitleInput.trim();
      const isCompact = browserCompactMode;
      const w = isCompact ? 300 : 340;
      const h = isCompact ? 84 : 248;
      const created = addItem({
        kind: 'browser',
        x: Math.round(center.x - w / 2),
        y: Math.round(center.y - h / 2),
        width: w,
        height: h,
        url: safeUrl,
        title: customTitle || hostLabel,
        siteName: hostLabel,
        compact: isCompact,
      });
      if (created) {
        void fetchAndApplyLinkPreview(created.id, safeUrl, Boolean(customTitle));
      }
    }

    setBrowserUrlInput('');
    setBrowserTitleInput('');
    setBrowserError(null);
    setActivePopover(null);
  };

  const handleCreateYouTubeCard = (e: FormEvent) => {
    e.preventDefault();
    const videoId = extractYouTubeVideoId(youtubeUrlInput);
    if (!videoId) {
      setYoutubeError('Please paste a valid YouTube link (youtube.com/watch?v=... or youtu.be/...).');
      return;
    }
    const center = getViewportCenterWorld();
    addItem({
      kind: 'youtube',
      x: Math.round(center.x - 240),
      y: Math.round(center.y - 160),
      width: 480,
      height: 316,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      videoId,
      title: youtubeTitleInput.trim() || 'YouTube Player',
    });
    setYoutubeUrlInput('');
    setYoutubeTitleInput('');
    setYoutubeError(null);
    setActivePopover(null);
  };

  const handleCreateImageFromUrl = (e: FormEvent) => {
    e.preventDefault();
    const safeUrl = sanitizeBoardUrl(imageUrlInput);
    if (!safeUrl) {
      setImageError('Please enter a valid http(s) image URL.');
      return;
    }
    const center = getViewportCenterWorld();
    addItem({
      kind: 'image',
      x: Math.round(center.x - 180),
      y: Math.round(center.y - 135),
      width: 360,
      height: 270,
      url: safeUrl,
      title: 'Image',
    });
    setImageUrlInput('');
    setImageError(null);
    setActivePopover(null);
  };

  const handleUploadImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    setImageError(null);
    try {
      const { dataUrl, width, height } = await compressImageFileToDataUrl(file);
      const scale = Math.min(1, 380 / Math.max(width, height, 1));
      const cardW = Math.max(180, Math.round(width * scale));
      const cardH = Math.max(140, Math.round(height * scale));
      const center = getViewportCenterWorld();
      addItem({
        kind: 'image',
        x: Math.round(center.x - cardW / 2),
        y: Math.round(center.y - cardH / 2),
        width: cardW,
        height: cardH,
        url: dataUrl,
        title: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Image',
      });
      setActivePopover(null);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setUploadingImage(false);
    }
  };

  // Search matching across active board items
  const searchMatches = useMemo(() => {
    const q = normalizeSearchTerm(searchQuery.trim());
    if (!q) return [];
    return activePageItems
      .filter((item) => {
        const hay = normalizeSearchTerm(
          [item.text, item.title, item.url, item.stickerId, item.shapeType, item.widgetType]
            .filter(Boolean)
            .join(' ')
        );
        return hay.includes(q);
      })
      .sort((a, b) => a.y - b.y || a.x - b.x);
  }, [activePageItems, searchQuery]);

  const searchMatchIdSet = useMemo(
    () => new Set(searchMatches.map((m) => m.id)),
    [searchMatches]
  );

  const focusItemInViewport = useCallback((item: WhiteboardItemRecord) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const targetZoom = Math.min(1.05, Math.max(0.75, viewportRef.current.zoom));
    const cx = item.x + item.width / 2;
    const cy = item.y + item.height / 2;
    setViewport({
      zoom: targetZoom,
      x: rect.width / 2 - cx * targetZoom,
      y: rect.height / 2 - cy * targetZoom,
    });
    setSelectedId(item.id);
  }, []);

  useEffect(() => {
    if (searchMatches.length === 0) {
      setActiveMatchIdx(0);
      return;
    }
    const safeIdx = activeMatchIdx % searchMatches.length;
    if (safeIdx !== activeMatchIdx) setActiveMatchIdx(safeIdx);
    focusItemInViewport(searchMatches[safeIdx]);
  }, [searchMatches, activeMatchIdx, focusItemInViewport]);

  const toggleElementsPanel = useCallback(() => {
    if (compactControls) {
      setZoomPopoverOpen(false);
      setActivePopover(null);
    }
    setElementsPanelOpen((open) => !open);
  }, [compactControls]);

  useEffect(() => {
    if (!compactControls) setZoomPopoverOpen(false);
  }, [compactControls]);

  useEffect(() => {
    const ownerDocument = rootRef.current?.ownerDocument;
    if (!ownerDocument || !compactControls || (!zoomPopoverOpen && !elementsPanelOpen)) return;
    const dismissOutside = (event: PointerEvent) => {
      const path = event.composedPath();
      if (zoomPopoverOpen && (!zoomRegionRef.current || !path.includes(zoomRegionRef.current))) {
        setZoomPopoverOpen(false);
      }
      if (elementsPanelOpen && (!elementsTriggerRef.current || !path.includes(elementsTriggerRef.current)) &&
          !path.some((node) => node instanceof Element && node.id === elementsPanelId)) {
        setElementsPanelOpen(false);
      }
    };
    ownerDocument.addEventListener('pointerdown', dismissOutside, true);
    return () => ownerDocument.removeEventListener('pointerdown', dismissOutside, true);
  }, [compactControls, elementsPanelId, elementsPanelOpen, zoomPopoverOpen]);

  // Global keyboard shortcuts & smart URL paste
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isBoardEvent(e, root) || e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setBackgroundPickerOpen(false);
        setSearchOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 20);
        return;
      }

      if (e.key === 'Escape') {
        if (compactControls && (zoomPopoverOpen || elementsPanelOpen)) {
          e.preventDefault();
          setZoomPopoverOpen(false);
          setElementsPanelOpen(false);
          (zoomPopoverOpen ? zoomTriggerRef : elementsTriggerRef).current?.focus();
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          setSearchQuery('');
          return;
        }
        if (activePopover) {
          setActivePopover(null);
          return;
        }
        if (tool === 'pencil' || tool === 'arrow') {
          setTool('select');
          setArrowHoverSnap(null);
          setLiveArrowDraft(null);
          return;
        }
        if (editingTextIdRef.current) {
          setEditingTextId(null);
          return;
        }
        setSnapGuides([]);
        setMarqueeRect(null);
        setInteractiveEmbedId(null);
        setSelectedIds(new Set());
        return;
      }

      if (isTypingTarget(e.target)) return;
      const isButtonInteraction = e.target instanceof Element && e.target.closest('button, a, select');
      if (isButtonInteraction && (e.code === 'Space' || e.key === 'Enter')) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        const pageItems = getItemsForPage(activePageIdRef.current);
        if (pageItems.length > 0) {
          e.preventDefault();
          setSelectedIds(new Set(pageItems.map((it) => it.id)));
          setEditingTextId(null);
          setActivePopover(null);
        }
        return;
      }

      if (e.key === 'Enter' && selectedId && canEdit) {
        const selected = itemsRef.current[selectedId];
        if (
          selected &&
          (selected.kind === 'sticky' ||
            selected.kind === 'text' ||
            selected.kind === 'shape' ||
            selected.kind === 'arrow')
        ) {
          e.preventDefault();
          setEditingTextId(selected.id);
          return;
        }
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && selectedIdsRef.current.size > 0) {
        e.preventDefault();
        if (selectedIdsRef.current.size > 1) {
          duplicateSelectedItems();
        } else if (selectedId) {
          duplicateItem(selectedId);
        }
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIdsRef.current.size > 0 && canEdit) {
        e.preventDefault();
        if (selectedIdsRef.current.size > 1) {
          deleteSelectedItems();
        } else if (selectedId) {
          deleteItem(selectedId);
        }
        return;
      }

      if (selectedId && canEdit && (e.key === ']' || e.key === '[')) {
        e.preventDefault();
        if (e.key === ']') {
          if (e.metaKey || e.ctrlKey) handleBringToFront(selectedId);
          else handleMoveLayerStep(selectedId, 'up');
        } else {
          if (e.metaKey || e.ctrlKey) handleSendToBack(selectedId);
          else handleMoveLayerStep(selectedId, 'down');
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'v') setTool('select');
      else if (lower === 'h') setTool('hand');
      else if (lower === 'p' && canEdit) {
        setTool((prev) => (prev === 'pencil' ? 'select' : 'pencil'));
        setActivePopover(null);
      } else if (lower === 'a' && canEdit && !e.metaKey && !e.ctrlKey) {
        setTool((prev) => (prev === 'arrow' ? 'select' : 'arrow'));
        setActivePopover(null);
      } else if (lower === 'l') toggleElementsPanel();
      else if (lower === 't' && canEdit) handleAddText();
      else if (lower === 's' && canEdit) handleAddSticky();
      else if (lower === 'k' && canEdit) setActivePopover((p) => (p === 'stickers' ? null : 'stickers'));
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!isBoardEvent(e, root)) return;
      if (e.code === 'Space') setSpacePressed(false);
    };

    const onPaste = (e: ClipboardEvent) => {
      if (!isBoardEvent(e, root) || !canEdit || isTypingTarget(e.target)) return;
      const text = e.clipboardData?.getData('text')?.trim();
      if (!text) return;

      const ytId = extractYouTubeVideoId(text);
      if (ytId) {
        e.preventDefault();
        const center = getViewportCenterWorld();
        addItem({
          kind: 'youtube',
          x: Math.round(center.x - 240),
          y: Math.round(center.y - 160),
          width: 480,
          height: 316,
          url: `https://www.youtube.com/watch?v=${ytId}`,
          videoId: ytId,
          title: 'YouTube Player',
        });
        return;
      }

      const safeUrl = sanitizeBoardUrl(text);
      if (safeUrl) {
        e.preventDefault();
        const center = getViewportCenterWorld();
        if (/\.gif(\?.*)?$/i.test(safeUrl)) {
          addItem({
            kind: 'gif',
            x: Math.round(center.x - 130),
            y: Math.round(center.y - 100),
            width: 260,
            height: 200,
            url: safeUrl,
            title: 'GIF',
            paused: false,
          });
        } else if (/\.(png|jpe?g|webp|svg)(\?.*)?$/i.test(safeUrl)) {
          addItem({
            kind: 'image',
            x: Math.round(center.x - 180),
            y: Math.round(center.y - 135),
            width: 360,
            height: 270,
            url: safeUrl,
            title: 'Image',
          });
        } else {
          const host = getHostnameLabel(safeUrl);
          const created = addItem({
            kind: 'browser',
            x: Math.round(center.x - 170),
            y: Math.round(center.y - 124),
            width: 340,
            height: 248,
            url: safeUrl,
            title: host,
            siteName: host,
            compact: false,
          });
          if (created) {
            void fetchAndApplyLinkPreview(created.id, safeUrl, false);
          }
        }
      }
    };

    const root = rootRef.current;
    if (!root) return;
    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('keyup', onKeyUp);
    root.addEventListener('paste', onPaste);
    return () => {
      root.removeEventListener('keydown', onKeyDown);
      root.removeEventListener('keyup', onKeyUp);
      root.removeEventListener('paste', onPaste);
    };
  }, [
    activePopover,
    addItem,
    canEdit,
    compactControls,
    deleteItem,
    deleteSelectedItems,
    duplicateItem,
    duplicateSelectedItems,
    elementsPanelOpen,
    fetchAndApplyLinkPreview,
    getItemsForPage,
    getViewportCenterWorld,
    handleAddSticky,
    handleAddText,
    handleBringToFront,
    handleMoveLayerStep,
    handleRedo,
    handleSendToBack,
    handleUndo,
    searchOpen,
    selectedId,
    toggleElementsPanel,
    tool,
    zoomPopoverOpen,
  ]);

  // Non-passive native wheel handler so Ctrl/Cmd + Mouse Wheel (and pinch) zooms ONLY the canvas
  // and never triggers browser page/font zoom.
  const interactiveEmbedIdRef = useRef<string | null>(interactiveEmbedId);
  interactiveEmbedIdRef.current = interactiveEmbedId;

  useEffect(() => {
    const onNativeWheel = (e: WheelEvent) => {
      const el = canvasRef.current;
      if (!el || !isBoardEvent(e, root)) return;

      const isZoomGesture = e.ctrlKey || e.metaKey;
      const target = e.target as HTMLElement | null;

      if (isZoomGesture) {
        // Always prevent browser page/font zoom when Ctrl/Cmd + Wheel is used in the whiteboard
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const pointerX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        const pointerY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
        // Normalize line/page delta modes (e.g. Firefox mouse wheel) so zoom speed feels consistent
        const rawDelta =
          e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * 240 : e.deltaY;
        const clampedDelta = Math.max(-180, Math.min(180, rawDelta));
        const factor = Math.exp(-clampedDelta * 0.0024);

        setViewport((vp) => {
          const nextZoom = Math.max(0.25, Math.min(2.4, vp.zoom * factor));
          const worldX = (pointerX - vp.x) / vp.zoom;
          const worldY = (pointerY - vp.y) / vp.zoom;
          return {
            zoom: nextZoom,
            x: pointerX - worldX * nextZoom,
            y: pointerY - worldY * nextZoom,
          };
        });
        return;
      }

      // Only pan when wheeling inside the canvas area
      if (!target || !el.contains(target)) return;

      // Allow natural scrolling inside an active interactive iframe
      if (interactiveEmbedIdRef.current && target.closest('[data-embed-interactive="true"]')) {
        return;
      }

      // Allow natural scrolling inside scrollable panels, popovers, widgets, or textareas
      let node: HTMLElement | null = target;
      while (node && node !== el) {
        const style = window.getComputedStyle(node);
        const canScrollY =
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          node.scrollHeight > node.clientHeight + 2;
        const canScrollX =
          (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
          node.scrollWidth > node.clientWidth + 2;
        if (canScrollY || canScrollX) {
          return;
        }
        node = node.parentElement;
      }

      e.preventDefault();
      setViewport((vp) => ({
        ...vp,
        x: vp.x - e.deltaX,
        y: vp.y - e.deltaY,
      }));
    };

    const onZoomKeyboard = (e: KeyboardEvent) => {
      if (!isBoardEvent(e, root) || e.defaultPrevented || !(e.ctrlKey || e.metaKey)) return;
      if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_' || e.key === '0') {
        e.preventDefault();
        const el = canvasRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        if (e.key === '0') {
          setViewport((vp) => ({ ...vp, zoom: 1 }));
          return;
        }
        const factor = e.key === '-' || e.key === '_' ? 0.85 : 1.18;
        setViewport((vp) => {
          const nextZoom = Math.max(0.25, Math.min(2.4, vp.zoom * factor));
          const worldX = (cx - vp.x) / vp.zoom;
          const worldY = (cy - vp.y) / vp.zoom;
          return {
            zoom: nextZoom,
            x: cx - worldX * nextZoom,
            y: cy - worldY * nextZoom,
          };
        });
      }
    };

    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    canvas.addEventListener('wheel', onNativeWheel, { passive: false });
    root.addEventListener('keydown', onZoomKeyboard);
    return () => {
      canvas.removeEventListener('wheel', onNativeWheel);
      root.removeEventListener('keydown', onZoomKeyboard);
    };
  }, []);

  const hasBoundArrowTo = useCallback(
    (targetIds: Set<string>): boolean => {
      const pageItems = getItemsForPage(activePageIdRef.current);
      for (const it of pageItems) {
        if (it.kind !== 'arrow' || !it.arrowData) continue;
        if (
          (it.arrowData.startBinding && targetIds.has(it.arrowData.startBinding.itemId)) ||
          (it.arrowData.endBinding && targetIds.has(it.arrowData.endBinding.itemId))
        ) {
          return true;
        }
      }
      return false;
    },
    [getItemsForPage]
  );

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Interactive straight / curved arrow drawing mode with magnetic anchor snapping
    if (tool === 'arrow' && canEdit && !spacePressed && e.button === 0) {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vp = viewportRef.current;
      const worldPt: Point2D = {
        x: Math.round(((e.clientX - rect.left - vp.x) / vp.zoom) * 10) / 10,
        y: Math.round(((e.clientY - rect.top - vp.y) / vp.zoom) * 10) / 10,
      };
      const pageItems = getItemsForPage(activePageIdRef.current);
      const snap = e.altKey ? null : findNearestSnapAnchor(worldPt, pageItems, vp.zoom);
      const startPt = snap ? { x: snap.x, y: snap.y } : worldPt;
      const draft: WhiteboardArrowData = {
        startX: startPt.x,
        startY: startPt.y,
        endX: startPt.x,
        endY: startPt.y,
        curveType: 'straight',
        curveOffset: 0,
        strokeStyle: 'solid',
        headStyle: 'end',
        startBinding: snap ? { itemId: snap.itemId, anchor: snap.anchor } : undefined,
      };

      setSelectedId(null);
      setEditingTextId(null);
      setInteractiveEmbedId(null);
      setActivePopover(null);
      setArrowHoverSnap(snap);
      setLiveArrowDraft(draft);

      dragRef.current = {
        mode: 'arrow-create',
        pointerId: e.pointerId,
        captured: true,
        liveArrowData: draft,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origVpX: vp.x,
        origVpY: vp.y,
        origItemX: 0,
        origItemY: 0,
        origW: 0,
        origH: 0,
        origRotation: 0,
        liveX: 0,
        liveY: 0,
        liveW: 0,
        liveH: 0,
        moved: false,
      };
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }

    // Freehand rounded pencil drawing mode
    if (tool === 'pencil' && canEdit && !spacePressed && e.button === 0) {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vp = viewportRef.current;
      const worldPt: Point2D = {
        x: (e.clientX - rect.left - vp.x) / vp.zoom,
        y: (e.clientY - rect.top - vp.y) / vp.zoom,
      };
      setSelectedId(null);
      setEditingTextId(null);
      setInteractiveEmbedId(null);
      setActivePopover(null);
      activeStrokePointsRef.current = [worldPt];
      setLiveStrokePath(buildSmoothRoundedSvgPath([worldPt]));
      dragRef.current = {
        mode: 'draw',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origVpX: vp.x,
        origVpY: vp.y,
        origItemX: 0,
        origItemY: 0,
        origW: 0,
        origH: 0,
        origRotation: 0,
        liveX: 0,
        liveY: 0,
        liveW: 0,
        liveH: 0,
        moved: false,
      };
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }

    if (e.button === 1 || tool === 'hand' || spacePressed) {
      dragRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origVpX: viewportRef.current.x,
        origVpY: viewportRef.current.y,
        origItemX: 0,
        origItemY: 0,
        origW: 0,
        origH: 0,
        origRotation: 0,
        liveX: 0,
        liveY: 0,
        liveW: 0,
        liveH: 0,
        moved: false,
      };
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }

    // Marquee box selection when dragging on empty canvas in Select mode
    if (e.target === e.currentTarget && tool === 'select' && !spacePressed && e.button === 0) {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vp = viewportRef.current;
      const startWorldX = (e.clientX - rect.left - vp.x) / vp.zoom;
      const startWorldY = (e.clientY - rect.top - vp.y) / vp.zoom;
      const baseIds = e.shiftKey ? new Set(selectedIdsRef.current) : new Set<string>();

      if (!e.shiftKey) {
        setSelectedIds(new Set());
      }
      setEditingTextId(null);
      setInteractiveEmbedId(null);
      setActivePopover(null);

      dragRef.current = {
        mode: 'marquee',
        pointerId: e.pointerId,
        captured: true,
        marqueeStartWorldX: startWorldX,
        marqueeStartWorldY: startWorldY,
        marqueeBaseIds: baseIds,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origVpX: vp.x,
        origVpY: vp.y,
        origItemX: 0,
        origItemY: 0,
        origW: 0,
        origH: 0,
        origRotation: 0,
        liveX: 0,
        liveY: 0,
        liveW: 0,
        liveH: 0,
        moved: false,
      };
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    }
  };

  const handleArrowHandlePointerDown = (
    e: ReactPointerEvent<HTMLElement>,
    item: WhiteboardItemRecord,
    handle: 'start' | 'end' | 'curve'
  ) => {
    const canvas = canvasRef.current;
    if (!canvas || !canEdit || !item.arrowData || tool === 'hand' || tool === 'pencil' || spacePressed) return;
    e.stopPropagation();

    const { start, end, mid } = computeArrowGeometry(item.arrowData, itemsRef.current);
    const anchor = handle === 'start' ? start : handle === 'end' ? end : mid;
    const rect = canvas.getBoundingClientRect();
    const { x, y, zoom } = viewportRef.current;
    const arrowHandleGrabOffset = {
      x: anchor.x - (e.clientX - rect.left - x) / zoom,
      y: anchor.y - (e.clientY - rect.top - y) / zoom,
    };
    const normalized: WhiteboardArrowData = {
      ...item.arrowData,
      startX: start.x,
      startY: start.y,
      endX: end.x,
      endY: end.y,
    };

    setEditingTextId(null);
    setActivePopover(null);
    setSelectedId(item.id);
    setIsDraggingItem(true);

    dragRef.current = {
      mode: 'arrow-handle',
      arrowHandle: handle,
      arrowHandleGrabOffset,
      itemId: item.id,
      origArrowData: normalized,
      liveArrowData: { ...normalized },
      pointerId: e.pointerId,
      captured: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origVpX: viewportRef.current.x,
      origVpY: viewportRef.current.y,
      origItemX: item.x,
      origItemY: item.y,
      origW: item.width,
      origH: item.height,
      origRotation: 0,
      liveX: item.x,
      liveY: item.y,
      liveW: item.width,
      liveH: item.height,
      snapshotBeforeDrag: itemsRef.current,
      moved: false,
    };
    try {
      canvasRef.current?.setPointerCapture(e.pointerId);
      dragRef.current.captured = true;
    } catch {
      // Ignore synthetic/detached pointer
    }
  };

  const handleItemPointerDown = (
    e: ReactPointerEvent<HTMLElement | SVGElement>,
    item: WhiteboardItemRecord,
    mode: 'move' | 'resize' | 'rotate',
    resizeDir: 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se' = 'se'
  ) => {
    if (tool === 'hand' || tool === 'pencil' || tool === 'arrow' || spacePressed || e.button === 1) return;
    e.stopPropagation();
    lockedToolbarAnchorRef.current = null;

    // Shift + Click toggles item membership in multi-selection
    if (mode === 'move' && e.shiftKey) {
      setEditingTextId(null);
      setActivePopover(null);
      setInteractiveEmbedId(null);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
      return;
    }

    const currentSel = selectedIdsRef.current;
    const isGroupMove = mode === 'move' && currentSel.size > 1 && currentSel.has(item.id);
    const wasSelectedBeforeDown = !isGroupMove && selectedId === item.id;
    const wasEditingBeforeDown = editingTextIdRef.current === item.id;

    if (mode === 'move' && wasEditingBeforeDown) {
      return;
    }

    if (editingTextIdRef.current && editingTextIdRef.current !== item.id) {
      setEditingTextId(null);
    }

    setActivePopover(null);
    if (interactiveEmbedId && interactiveEmbedId !== item.id) {
      setInteractiveEmbedId(null);
    }

    if (!isGroupMove) {
      setSelectedId(item.id);
    }
    if (!canEdit) return;

    const snapshotBeforeDrag = itemsRef.current;

    if (isGroupMove) {
      const pageItems = getItemsForPage(activePageIdRef.current);
      const groupMembers = pageItems
        .filter((it) => currentSel.has(it.id))
        .map((it) => ({
          id: it.id,
          origX: it.x,
          origY: it.y,
          width: it.width,
          height: it.height,
          rotation: it.rotation || 0,
        }));
      if (groupMembers.length === 0) return;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const m of groupMembers) {
        minX = Math.min(minX, m.origX);
        minY = Math.min(minY, m.origY);
        maxX = Math.max(maxX, m.origX + m.width);
        maxY = Math.max(maxY, m.origY + m.height);
      }

      const memberIdSet = new Set(groupMembers.map((m) => m.id));
      dragRef.current = {
        mode: 'move',
        itemId: item.id,
        hasConnectedArrows: hasBoundArrowTo(memberIdSet),
        groupItems: groupMembers,
        groupOrigBounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
        liveDeltaX: 0,
        liveDeltaY: 0,
        pointerId: e.pointerId,
        captured: false,
        wasSelectedBeforeDown: false,
        wasEditingBeforeDown: false,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origVpX: viewportRef.current.x,
        origVpY: viewportRef.current.y,
        origItemX: item.x,
        origItemY: item.y,
        origW: item.width,
        origH: item.height,
        origRotation: item.rotation || 0,
        liveX: item.x,
        liveY: item.y,
        liveW: item.width,
        liveH: item.height,
        liveRotation: item.rotation || 0,
        snapshotBeforeDrag,
        moved: false,
      };
      return;
    }

    const resolvedArrow =
      item.kind === 'arrow' && item.arrowData
        ? (() => {
            const { start, end } = resolveArrowEndpoints(item.arrowData, itemsRef.current);
            return {
              ...item.arrowData,
              startX: start.x,
              startY: start.y,
              endX: end.x,
              endY: end.y,
            };
          })()
        : undefined;

    let rotateStartAngleRad: number | undefined;
    let rotateCenterWorldX: number | undefined;
    let rotateCenterWorldY: number | undefined;
    if (mode === 'rotate') {
      const el = canvasRef.current;
      const rect = el ? el.getBoundingClientRect() : { left: 0, top: 0 };
      const vp = viewportRef.current;
      const startWorldX = (e.clientX - rect.left - vp.x) / vp.zoom;
      const startWorldY = (e.clientY - rect.top - vp.y) / vp.zoom;
      rotateCenterWorldX = item.x + item.width / 2;
      rotateCenterWorldY = item.y + item.height / 2;
      rotateStartAngleRad = Math.atan2(
        startWorldY - rotateCenterWorldY,
        startWorldX - rotateCenterWorldX
      );
    }

    dragRef.current = {
      mode,
      resizeDir: mode === 'resize' ? resizeDir : undefined,
      itemId: item.id,
      origArrowData: resolvedArrow,
      hasConnectedArrows: item.kind !== 'arrow' && hasBoundArrowTo(new Set([item.id])),
      pointerId: e.pointerId,
      captured: false,
      wasSelectedBeforeDown,
      wasEditingBeforeDown,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origVpX: viewportRef.current.x,
      origVpY: viewportRef.current.y,
      origItemX: item.x,
      origItemY: item.y,
      origW: item.width,
      origH: item.height,
      origRotation: item.rotation || 0,
      liveX: item.x,
      liveY: item.y,
      liveW: item.width,
      liveH: item.height,
      liveRotation: item.rotation || 0,
      rotateStartAngleRad,
      rotateCenterWorldX,
      rotateCenterWorldY,
      snapshotBeforeDrag,
      moved: false,
    };
    // For resize and rotate handles, capture immediately so fast drags never escape the handle.
    // For item move, defer pointer capture until actual drag starts (> 3px) so click & dblclick
    // always reach the item (sticky notes, text boxes, and shapes).
    if (mode === 'resize' || mode === 'rotate') {
      try {
        canvasRef.current?.setPointerCapture(e.pointerId);
        dragRef.current.captured = true;
      } catch {
        // Ignore if synthetic/detached pointer
      }
    }
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = canvasRef.current;
    let worldX = 0;
    let worldY = 0;
    if (el) {
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const vp = viewportRef.current;
      worldX = (sx - vp.x) / vp.zoom;
      worldY = (sy - vp.y) / vp.zoom;
    }

    const drag = dragRef.current;
    if (!drag) {
      if (tool === 'arrow' && canEdit && el) {
        const snap = e.altKey
          ? null
          : findNearestSnapAnchor(
              { x: worldX, y: worldY },
              getItemsForPage(activePageIdRef.current),
              viewportRef.current.zoom
            );
        setArrowHoverSnap((prev) => {
          if (!prev && !snap) return prev;
          if (prev && snap && prev.itemId === snap.itemId && prev.anchor === snap.anchor) {
            return prev;
          }
          return snap;
        });
      }
      return;
    }

    if (drag.mode === 'arrow-create' && drag.liveArrowData) {
      const dxC = e.clientX - drag.startClientX;
      const dyC = e.clientY - drag.startClientY;
      if (!drag.moved && Math.hypot(dxC, dyC) > 4) {
        drag.moved = true;
      }
      const pageItems = getItemsForPage(activePageIdRef.current);
      const excludeSelf =
        drag.liveArrowData.startBinding &&
        Math.hypot(worldX - drag.liveArrowData.startX, worldY - drag.liveArrowData.startY) < 40
          ? new Set([drag.liveArrowData.startBinding.itemId])
          : undefined;
      const snap = e.altKey
        ? null
        : findNearestSnapAnchor(
            { x: worldX, y: worldY },
            pageItems,
            viewportRef.current.zoom,
            excludeSelf
          );
      const endPt = snap
        ? { x: snap.x, y: snap.y }
        : { x: Math.round(worldX * 10) / 10, y: Math.round(worldY * 10) / 10 };
      drag.liveArrowData = {
        ...drag.liveArrowData,
        endX: endPt.x,
        endY: endPt.y,
        endBinding: snap ? { itemId: snap.itemId, anchor: snap.anchor } : undefined,
      };
      setArrowHoverSnap(snap);
      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          if (dragRef.current?.liveArrowData) {
            setLiveArrowDraft({ ...dragRef.current.liveArrowData });
          }
        });
      }
      return;
    }

    if (drag.mode === 'arrow-handle' && drag.itemId && drag.liveArrowData && drag.arrowHandle && drag.arrowHandleGrabOffset) {
      if (e.pointerId !== drag.pointerId) return;
      const dxH = e.clientX - drag.startClientX;
      const dyH = e.clientY - drag.startClientY;
      if (!drag.moved && Math.hypot(dxH, dyH) <= 2) return;
      drag.moved = true;

      const dragPoint = {
        x: worldX + drag.arrowHandleGrabOffset.x,
        y: worldY + drag.arrowHandleGrabOffset.y,
      };
      const current = drag.liveArrowData;

      if (drag.arrowHandle === 'curve') {
        const { start, end } = resolveArrowEndpoints(current, itemsRef.current);
        const { curveType, curveOffset } = projectMidpointToCurveOffset(start, end, dragPoint);
        drag.liveArrowData = {
          ...current,
          curveType,
          curveOffset,
        };
      } else {
        const snap = e.altKey
          ? null
          : findNearestSnapAnchor(
              dragPoint,
              getItemsForPage(activePageIdRef.current),
              viewportRef.current.zoom
            );
        const pt = snap
          ? { x: snap.x, y: snap.y }
          : { x: Math.round(dragPoint.x * 10) / 10, y: Math.round(dragPoint.y * 10) / 10 };
        setArrowHoverSnap(snap);
        if (drag.arrowHandle === 'start') {
          drag.liveArrowData = {
            ...current,
            startX: pt.x,
            startY: pt.y,
            startBinding: snap ? { itemId: snap.itemId, anchor: snap.anchor } : undefined,
          };
        } else {
          drag.liveArrowData = {
            ...current,
            endX: pt.x,
            endY: pt.y,
            endBinding: snap ? { itemId: snap.itemId, anchor: snap.anchor } : undefined,
          };
        }
      }

      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          const cd = dragRef.current;
          if (cd?.itemId && cd.liveArrowData) {
            setLiveArrowEdit({ id: cd.itemId, arrowData: { ...cd.liveArrowData } });
          }
        });
      }
      return;
    }

    if (drag.mode === 'draw') {
      const vp = viewportRef.current;
      const minStep = Math.max(2.2, 3.6 / Math.max(0.5, vp.zoom));
      const nextPt: Point2D = { x: worldX, y: worldY };
      if (shouldAppendStrokePoint(activeStrokePointsRef.current, nextPt, minStep)) {
        activeStrokePointsRef.current.push(nextPt);
        drag.moved = true;
        if (strokeRafRef.current === null) {
          strokeRafRef.current = window.requestAnimationFrame(() => {
            strokeRafRef.current = null;
            const pts = activeStrokePointsRef.current;
            if (pts.length > 0) {
              setLiveStrokePath(buildSmoothRoundedSvgPath(smoothStrokePoints(pts, 1)));
            }
          });
        }
      }
      return;
    }

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const moveThreshold = drag.mode === 'rotate' ? 2 : 3;
    if (!drag.moved && Math.hypot(dx, dy) > moveThreshold) {
      drag.moved = true;
      if (drag.mode === 'move' || drag.mode === 'resize' || drag.mode === 'rotate') {
        setIsDraggingItem(true);
        if (!drag.captured && drag.pointerId !== undefined) {
          try {
            canvasRef.current?.setPointerCapture(drag.pointerId);
            drag.captured = true;
          } catch {
            // Ignore if pointer already ended
          }
        }
      }
    }

    if (drag.mode === 'marquee') {
      if (!drag.moved) return;
      const sx = drag.marqueeStartWorldX ?? worldX;
      const sy = drag.marqueeStartWorldY ?? worldY;
      const rect: WorldRect = {
        x: Math.min(sx, worldX),
        y: Math.min(sy, worldY),
        width: Math.abs(worldX - sx),
        height: Math.abs(worldY - sy),
      };
      setMarqueeRect(rect);

      const pageItems = getItemsForPage(activePageIdRef.current);
      const nextSel = new Set<string>(drag.marqueeBaseIds ?? []);
      for (const it of pageItems) {
        const intersects =
          it.x < rect.x + rect.width &&
          it.x + it.width > rect.x &&
          it.y < rect.y + rect.height &&
          it.y + it.height > rect.y;
        if (intersects) nextSel.add(it.id);
      }
      setSelectedIds((prev) => {
        if (prev.size === nextSel.size && Array.from(prev).every((id) => nextSel.has(id))) {
          return prev;
        }
        return nextSel;
      });
      return;
    }

    if (drag.mode === 'pan') {
      pendingPanRef.current = { x: drag.origVpX + dx, y: drag.origVpY + dy };
      if (panRafRef.current === null) {
        panRafRef.current = window.requestAnimationFrame(() => {
          panRafRef.current = null;
          const next = pendingPanRef.current;
          if (next) {
            setViewport((vp) => ({ ...vp, x: next.x, y: next.y }));
          }
        });
      }
      return;
    }

    if (!drag.moved || !drag.itemId || !canEdit) return;
    const zoom = viewportRef.current.zoom;

    // Multi-item Group Move with Smart Alignment Guides
    if (drag.mode === 'move' && drag.groupItems && drag.groupItems.length > 1 && drag.groupOrigBounds) {
      let deltaX = dx / zoom;
      let deltaY = dy / zoom;

      if (!e.altKey) {
        const excludeIds = new Set(drag.groupItems.map((m) => m.id));
        const movingBox: WorldRect = {
          x: drag.groupOrigBounds.x + deltaX,
          y: drag.groupOrigBounds.y + deltaY,
          width: drag.groupOrigBounds.width,
          height: drag.groupOrigBounds.height,
        };
        const { snapDx, snapDy, guides } = computeSnapAlignment(
          movingBox,
          excludeIds,
          getItemsForPage(activePageIdRef.current),
          zoom
        );
        deltaX += snapDx;
        deltaY += snapDy;
        setSnapGuides(guides);
      } else {
        setSnapGuides((prev) => (prev.length > 0 ? [] : prev));
      }

      drag.liveDeltaX = Math.round(deltaX * 10) / 10;
      drag.liveDeltaY = Math.round(deltaY * 10) / 10;

      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          const currentDrag = dragRef.current;
          if (!currentDrag || !currentDrag.groupItems) return;
          const gdx = currentDrag.liveDeltaX ?? 0;
          const gdy = currentDrag.liveDeltaY ?? 0;
          const liveMap = currentDrag.hasConnectedArrows ? new Map<string, WorldBox>() : null;
          for (const member of currentDrag.groupItems) {
            const domEl = itemDomRefs.current.get(member.id);
            const nx = Math.round((member.origX + gdx) * 10) / 10;
            const ny = Math.round((member.origY + gdy) * 10) / 10;
            if (domEl) {
              domEl.style.transform = `translate3d(${nx}px, ${ny}px, 0) rotate(${member.rotation}deg)`;
            }
            if (liveMap) {
              liveMap.set(member.id, {
                x: nx,
                y: ny,
                width: member.width,
                height: member.height,
                rotation: member.rotation,
              });
            }
          }
          if (liveMap) setLiveMovedBoxes(liveMap);
        });
      }

      return;
    }

    const existing = itemsRef.current[drag.itemId];
    if (!existing) return;

    if (drag.mode === 'move') {
      let nextX = drag.origItemX + dx / zoom;
      let nextY = drag.origItemY + dy / zoom;

      if (!e.altKey) {
        const { snapDx, snapDy, guides } = computeSnapAlignment(
          { x: nextX, y: nextY, width: drag.origW, height: drag.origH },
          new Set([drag.itemId]),
          getItemsForPage(activePageIdRef.current),
          zoom
        );
        nextX += snapDx;
        nextY += snapDy;
        setSnapGuides(guides);
      } else {
        setSnapGuides((prev) => (prev.length > 0 ? [] : prev));
      }

      drag.liveX = Math.round(nextX * 10) / 10;
      drag.liveY = Math.round(nextY * 10) / 10;
    } else if (drag.mode === 'resize') {
      const minW =
        existing.kind === 'youtube'
          ? 280
          : existing.kind === 'widget'
          ? 260
          : existing.kind === 'browser'
          ? 220
          : existing.kind === 'drawing'
          ? 32
          : existing.kind === 'sticker' || existing.kind === 'shape'
          ? 64
          : 140;
      const minH =
        existing.kind === 'youtube'
          ? 200
          : existing.kind === 'widget'
          ? 200
          : existing.kind === 'browser'
          ? 74
          : existing.kind === 'drawing'
          ? 32
          : existing.kind === 'sticker' || existing.kind === 'shape'
          ? 64
          : 56;
      const maxW = 3200;
      const maxH = 2400;

      const dir = drag.resizeDir || 'se';
      const resizesE = dir === 'e' || dir === 'ne' || dir === 'se';
      const resizesW = dir === 'w' || dir === 'nw' || dir === 'sw';
      const resizesS = dir === 's' || dir === 'se' || dir === 'sw';
      const resizesN = dir === 'n' || dir === 'ne' || dir === 'nw';
      const isCorner = (resizesE || resizesW) && (resizesN || resizesS);

      // Project world pointer delta into the element's local rotated frame
      const rad = (drag.origRotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const wdx = dx / zoom;
      const wdy = dy / zoom;
      const localDx = wdx * cos + wdy * sin;
      const localDy = -wdx * sin + wdy * cos;

      let nextW = drag.origW + (resizesE ? localDx : resizesW ? -localDx : 0);
      let nextH = drag.origH + (resizesS ? localDy : resizesN ? -localDy : 0);

      const lockAspect =
        isCorner &&
        drag.origW > 0 &&
        drag.origH > 0 &&
        (existing.kind === 'image' ||
          existing.kind === 'sticker' ||
          existing.kind === 'gif' ||
          e.shiftKey);

      if (lockAspect) {
        const aspect = drag.origW / drag.origH;
        const scaleW = nextW / drag.origW;
        const scaleH = nextH / drag.origH;
        const chosenScale =
          Math.abs(scaleW - 1) >= Math.abs(scaleH - 1) ? scaleW : scaleH;
        const minScale = Math.max(minW / drag.origW, minH / drag.origH);
        const maxScale = Math.min(maxW / drag.origW, maxH / drag.origH);
        const clampedScale = Math.max(minScale, Math.min(maxScale, chosenScale));
        nextW = Math.round(drag.origW * clampedScale);
        nextH = Math.round(nextW / aspect);
        nextW = Math.max(minW, Math.min(maxW, nextW));
        nextH = Math.max(minH, Math.min(maxH, nextH));
      } else {
        nextW = Math.max(minW, Math.min(maxW, Math.round(nextW)));
        nextH = Math.max(minH, Math.min(maxH, Math.round(nextH)));
      }

      // Keep the opposite edge/corner pinned in world space (even when rotated)
      const dw = nextW - drag.origW;
      const dh = nextH - drag.origH;
      const localCenterShiftX = (resizesE ? dw / 2 : 0) + (resizesW ? -dw / 2 : 0);
      const localCenterShiftY = (resizesS ? dh / 2 : 0) + (resizesN ? -dh / 2 : 0);
      const worldCenterShiftX = localCenterShiftX * cos - localCenterShiftY * sin;
      const worldCenterShiftY = localCenterShiftX * sin + localCenterShiftY * cos;

      drag.liveW = nextW;
      drag.liveH = nextH;
      drag.liveX = Math.round((drag.origItemX + drag.origW / 2 + worldCenterShiftX - nextW / 2) * 10) / 10;
      drag.liveY = Math.round((drag.origItemY + drag.origH / 2 + worldCenterShiftY - nextH / 2) * 10) / 10;
    } else if (
      drag.mode === 'rotate' &&
      drag.rotateCenterWorldX !== undefined &&
      drag.rotateCenterWorldY !== undefined &&
      drag.rotateStartAngleRad !== undefined
    ) {
      const currentAngleRad = Math.atan2(
        worldY - drag.rotateCenterWorldY,
        worldX - drag.rotateCenterWorldX
      );
      const deltaDeg = ((currentAngleRad - drag.rotateStartAngleRad) * 180) / Math.PI;
      let nextDeg = normalizeRotationDeg(drag.origRotation + deltaDeg);
      if (e.shiftKey) {
        nextDeg = normalizeRotationDeg(Math.round(nextDeg / 15) * 15);
      } else if (!e.altKey) {
        const cardinals = [0, 90, -90, 180];
        const snapped = cardinals.find((c) => Math.abs(normalizeRotationDeg(nextDeg - c)) <= 4);
        nextDeg = snapped !== undefined ? snapped : Math.round(nextDeg);
      } else {
        nextDeg = Math.round(nextDeg);
      }
      drag.liveRotation = nextDeg;
    }

    // Apply transform/size directly to the DOM (and top selection overlay) on the next animation frame
    if (dragRafRef.current === null) {
      dragRafRef.current = window.requestAnimationFrame(() => {
        dragRafRef.current = null;
        const currentDrag = dragRef.current;
        if (!currentDrag || !currentDrag.itemId) return;
        const liveRot =
          currentDrag.mode === 'rotate'
            ? (currentDrag.liveRotation ?? currentDrag.origRotation)
            : currentDrag.origRotation;
        const nextTransform = `translate3d(${currentDrag.liveX}px, ${currentDrag.liveY}px, 0) rotate(${liveRot}deg)`;
        const domEl = itemDomRefs.current.get(currentDrag.itemId);
        if (domEl) {
          domEl.style.transform = nextTransform;
          if (currentDrag.mode === 'resize') {
            domEl.style.width = `${currentDrag.liveW}px`;
            domEl.style.height = `${currentDrag.liveH}px`;
          }
        }
        const overlayEl = selectionOverlayDomRef.current;
        if (overlayEl) {
          overlayEl.style.transform = nextTransform;
          if (currentDrag.mode === 'resize') {
            overlayEl.style.width = `${currentDrag.liveW}px`;
            overlayEl.style.height = `${currentDrag.liveH}px`;
          }
        }
        if (currentDrag.mode === 'rotate') {
          setLiveRotateAngle(liveRot);
        }
        if (currentDrag.hasConnectedArrows) {
          setLiveMovedBoxes(
            new Map([
              [
                currentDrag.itemId,
                {
                  x: currentDrag.liveX,
                  y: currentDrag.liveY,
                  width: currentDrag.liveW,
                  height: currentDrag.liveH,
                  rotation: liveRot,
                },
              ],
            ])
          );
        }
      });
    }

  };

  const handleCanvasPointerUp = () => {
    if (dragRafRef.current !== null) {
      window.cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    if (strokeRafRef.current !== null) {
      window.cancelAnimationFrame(strokeRafRef.current);
      strokeRafRef.current = null;
    }
    const drag = dragRef.current;
    dragRef.current = null;
    setIsDraggingItem(false);
    setLiveRotateAngle(null);
    setSnapGuides([]);
    setLiveMovedBoxes(null);
    setLiveArrowEdit(null);
    setArrowHoverSnap(null);

    if (drag?.captured && drag.pointerId !== undefined) {
      try {
        canvasRef.current?.releasePointerCapture(drag.pointerId);
      } catch {
        // Ignore if already released
      }
    }

    if (drag?.mode === 'marquee') {
      setMarqueeRect(null);
      return;
    }

    if (drag && !canEdit && drag.mode !== 'pan') {
      setLiveArrowDraft(null);
      setLiveStrokePath(null);
      return;
    }

    if (drag?.mode === 'arrow-create') {
      const draft = drag.liveArrowData;
      setLiveArrowDraft(null);
      if (draft) {
        const len = Math.hypot(draft.endX - draft.startX, draft.endY - draft.startY);
        const finalArrowData: WhiteboardArrowData =
          !drag.moved || len < 14
            ? {
                ...draft,
                endX: Math.round((draft.startX + 180) * 10) / 10,
                endY: draft.startY,
                endBinding: undefined,
              }
            : draft;
        const geom = computeArrowGeometry(finalArrowData, itemsRef.current);
        addItem({
          kind: 'arrow',
          x: geom.bounds.x,
          y: geom.bounds.y,
          width: geom.bounds.width,
          height: geom.bounds.height,
          strokeColor: '#4f46e5',
          strokeWidth: 3,
          arrowData: {
            ...finalArrowData,
            startX: geom.start.x,
            startY: geom.start.y,
            endX: geom.end.x,
            endY: geom.end.y,
          },
          text: '',
        });
        setTool('select');
      }
      return;
    }

    if (drag?.mode === 'arrow-handle' && drag.itemId) {
      if (!drag.moved || !drag.liveArrowData) return;
      const latestArrow = itemsRef.current[drag.itemId];
      if (!latestArrow || latestArrow.kind !== 'arrow') return;
      const geom = computeArrowGeometry(drag.liveArrowData, itemsRef.current);
      const finalArrow: WhiteboardItemRecord = {
        ...latestArrow,
        x: geom.bounds.x,
        y: geom.bounds.y,
        width: geom.bounds.width,
        height: geom.bounds.height,
        arrowData: {
          ...drag.liveArrowData,
          startX: geom.start.x,
          startY: geom.start.y,
          endX: geom.end.x,
          endY: geom.end.y,
        },
        updatedBy: actorId,
        updatedAtMs: Date.now(),
      };
      if (drag.snapshotBeforeDrag) {
        pushUndoSnapshot(drag.snapshotBeforeDrag);
      }
      setItems((prev) => ({ ...prev, [finalArrow.id]: finalArrow }));
      itemsRef.current = { ...itemsRef.current, [finalArrow.id]: finalArrow };
      return;
    }

    if (drag?.mode === 'draw') {
      const rawPoints = activeStrokePointsRef.current;
      activeStrokePointsRef.current = [];
      setLiveStrokePath(null);
      const box = normalizeStrokeToDrawingBox(rawPoints, pencilWidth);
      if (box) {
        addItem(
          {
            kind: 'drawing',
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            viewBoxWidth: box.viewBoxWidth,
            viewBoxHeight: box.viewBoxHeight,
            svgPath: box.svgPath,
            strokeColor: pencilColor,
            strokeWidth: pencilWidth,
          },
          { autoSelect: false }
        );
      }
      return;
    }

    if (!drag || drag.mode === 'pan' || !drag.itemId) return;

    const recomputeConnectedArrows = (
      movedIds: Set<string>,
      nextItemsMap: Record<string, WhiteboardItemRecord>,
      now: number
    ): WhiteboardItemRecord[] => {
      const updates: WhiteboardItemRecord[] = [];
      for (const rec of Object.values(nextItemsMap)) {
        if (movedIds.has(rec.id) || rec.kind !== 'arrow' || !rec.arrowData) continue;
        const boundStart = Boolean(
          rec.arrowData.startBinding && movedIds.has(rec.arrowData.startBinding.itemId)
        );
        const boundEnd = Boolean(
          rec.arrowData.endBinding && movedIds.has(rec.arrowData.endBinding.itemId)
        );
        if (!boundStart && !boundEnd) continue;
        const geom = computeArrowGeometry(rec.arrowData, nextItemsMap);
        updates.push({
          ...rec,
          x: geom.bounds.x,
          y: geom.bounds.y,
          width: geom.bounds.width,
          height: geom.bounds.height,
          arrowData: {
            ...rec.arrowData,
            startX: geom.start.x,
            startY: geom.start.y,
            endX: geom.end.x,
            endY: geom.end.y,
          },
          updatedBy: actorId,
          updatedAtMs: now,
        });
      }
      return updates;
    };

    // Commit multi-item group drag in a single batch
    if (drag.mode === 'move' && drag.groupItems && drag.groupItems.length > 1) {
      if (!drag.moved) {
        // Plain click on one member of a multi-selection narrows selection to that item
        setSelectedId(drag.itemId);
        return;
      }
      const gdx = drag.liveDeltaX ?? 0;
      const gdy = drag.liveDeltaY ?? 0;
      const now = Date.now();
      const movedIdSet = new Set(drag.groupItems.map((m) => m.id));
      const updatedBatch: WhiteboardItemRecord[] = [];
      for (const member of drag.groupItems) {
        const latestMember = itemsRef.current[member.id];
        if (!latestMember) continue;
        if (latestMember.kind === 'arrow' && latestMember.arrowData) {
          const { start, end } = resolveArrowEndpoints(latestMember.arrowData, itemsRef.current);
          const keepStart = Boolean(
            latestMember.arrowData.startBinding &&
              movedIdSet.has(latestMember.arrowData.startBinding.itemId)
          );
          const keepEnd = Boolean(
            latestMember.arrowData.endBinding &&
              movedIdSet.has(latestMember.arrowData.endBinding.itemId)
          );
          const nextArrowData: WhiteboardArrowData = {
            ...latestMember.arrowData,
            startX: Math.round((start.x + gdx) * 10) / 10,
            startY: Math.round((start.y + gdy) * 10) / 10,
            endX: Math.round((end.x + gdx) * 10) / 10,
            endY: Math.round((end.y + gdy) * 10) / 10,
            startBinding: keepStart ? latestMember.arrowData.startBinding : undefined,
            endBinding: keepEnd ? latestMember.arrowData.endBinding : undefined,
          };
          const geom = computeArrowGeometry(nextArrowData, itemsRef.current);
          updatedBatch.push({
            ...latestMember,
            x: geom.bounds.x,
            y: geom.bounds.y,
            width: geom.bounds.width,
            height: geom.bounds.height,
            arrowData: nextArrowData,
            updatedBy: actorId,
            updatedAtMs: now,
          });
        } else {
          updatedBatch.push({
            ...latestMember,
            x: Math.round((member.origX + gdx) * 10) / 10,
            y: Math.round((member.origY + gdy) * 10) / 10,
            updatedBy: actorId,
            updatedAtMs: now,
          });
        }
      }
      if (updatedBatch.length === 0) return;

      const nextRef = { ...itemsRef.current };
      for (const rec of updatedBatch) nextRef[rec.id] = rec;
      const connectedArrowUpdates = recomputeConnectedArrows(movedIdSet, nextRef, now);
      for (const arr of connectedArrowUpdates) {
        nextRef[arr.id] = arr;
        updatedBatch.push(arr);
      }

      if (drag.snapshotBeforeDrag) {
        pushUndoSnapshot(drag.snapshotBeforeDrag);
      }
      setItems((prev) => {
        const next = { ...prev };
        for (const rec of updatedBatch) next[rec.id] = rec;
        return next;
      });
      itemsRef.current = nextRef;
      return;
    }

    const latest = itemsRef.current[drag.itemId];
    if (!latest) return;

    // Clicking an already-selected sticky note, text box, or shape without dragging opens inline editing
    if (
      !drag.moved &&
      drag.mode === 'move' &&
      drag.wasSelectedBeforeDown &&
      !drag.wasEditingBeforeDown &&
      canEdit &&
      (latest.kind === 'sticky' || latest.kind === 'text' || latest.kind === 'shape')
    ) {
      setEditingTextId(latest.id);
    }

    if (!drag.moved) return;

    const now = Date.now();
    let finalItem: WhiteboardItemRecord;
    if (latest.kind === 'arrow' && latest.arrowData && drag.origArrowData) {
      const adx = drag.liveX - drag.origItemX;
      const ady = drag.liveY - drag.origItemY;
      const nextArrowData: WhiteboardArrowData = {
        ...drag.origArrowData,
        startX: Math.round((drag.origArrowData.startX + adx) * 10) / 10,
        startY: Math.round((drag.origArrowData.startY + ady) * 10) / 10,
        endX: Math.round((drag.origArrowData.endX + adx) * 10) / 10,
        endY: Math.round((drag.origArrowData.endY + ady) * 10) / 10,
        startBinding: undefined,
        endBinding: undefined,
      };
      const geom = computeArrowGeometry(nextArrowData, itemsRef.current);
      finalItem = {
        ...latest,
        x: geom.bounds.x,
        y: geom.bounds.y,
        width: geom.bounds.width,
        height: geom.bounds.height,
        arrowData: nextArrowData,
        updatedBy: actorId,
        updatedAtMs: now,
      };
    } else if (drag.mode === 'rotate') {
      finalItem = {
        ...latest,
        rotation: drag.liveRotation ?? drag.origRotation,
        updatedBy: actorId,
        updatedAtMs: now,
      };
    } else {
      finalItem = {
        ...latest,
        x: drag.liveX,
        y: drag.liveY,
        width: drag.liveW,
        height: drag.liveH,
        updatedBy: actorId,
        updatedAtMs: now,
      };
    }

    const nextRef = { ...itemsRef.current, [finalItem.id]: finalItem };
    const connectedArrowUpdates = recomputeConnectedArrows(
      new Set([finalItem.id]),
      nextRef,
      now
    );
    const batchToSave = [finalItem, ...connectedArrowUpdates];
    for (const arr of connectedArrowUpdates) {
      nextRef[arr.id] = arr;
    }

    if (drag.snapshotBeforeDrag) {
      pushUndoSnapshot(drag.snapshotBeforeDrag);
    }

    setItems((prev) => {
      const next = { ...prev };
      for (const rec of batchToSave) next[rec.id] = rec;
      return next;
    });
    itemsRef.current = nextRef;
  };

  const zoomBy = (factor: number) => {
    const el = canvasRef.current;
    const rect = el ? el.getBoundingClientRect() : { width: 1000, height: 680 };
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    setViewport((vp) => {
      const nextZoom = Math.max(0.25, Math.min(2.4, vp.zoom * factor));
      const worldX = (cx - vp.x) / vp.zoom;
      const worldY = (cy - vp.y) / vp.zoom;
      return {
        zoom: nextZoom,
        x: cx - worldX * nextZoom,
        y: cy - worldY * nextZoom,
      };
    });
  };

  const sortedItems = useMemo(
    () => [...activePageItems].sort(compareWhiteboardLayerAsc),
    [activePageItems]
  );

  // High-performance GIF culling & active animation budget (only visible GIFs animate, max 8 closest to viewport center)
  const isCanvasTransforming = isDraggingItem || isViewportTransforming;
  const gifPlaybackMap = useMemo(() => {
    const map = new Map<string, { isVisible: boolean; withinBudget: boolean }>();
    const gifItems = activePageItems.filter((it) => it.kind === 'gif');
    if (gifItems.length === 0) return map;

    const zoom = Math.max(0.15, viewport.zoom);
    const margin = 120 / zoom;
    const viewLeft = -viewport.x / zoom - margin;
    const viewTop = -viewport.y / zoom - margin;
    const viewRight = (canvasSize.width - viewport.x) / zoom + margin;
    const viewBottom = (canvasSize.height - viewport.y) / zoom + margin;
    const centerX = (viewLeft + viewRight) / 2;
    const centerY = (viewTop + viewBottom) / 2;

    const visibleUnpaused: Array<{ id: string; distSq: number }> = [];
    for (const gif of gifItems) {
      const isVisible =
        gif.x + gif.width >= viewLeft &&
        gif.x <= viewRight &&
        gif.y + gif.height >= viewTop &&
        gif.y <= viewBottom;
      map.set(gif.id, { isVisible, withinBudget: false });
      if (isVisible && !gif.paused) {
        const dx = gif.x + gif.width / 2 - centerX;
        const dy = gif.y + gif.height / 2 - centerY;
        visibleUnpaused.push({ id: gif.id, distSq: dx * dx + dy * dy });
      }
    }

    visibleUnpaused.sort((a, b) => a.distSq - b.distSq);
    const MAX_ACTIVE_GIFS = 8;
    for (let i = 0; i < Math.min(MAX_ACTIVE_GIFS, visibleUnpaused.length); i++) {
      const entry = map.get(visibleUnpaused[i].id);
      if (entry) entry.withinBudget = true;
    }
    return map;
  }, [activePageItems, viewport.x, viewport.y, viewport.zoom, canvasSize.width, canvasSize.height]);

  const selectedItem =
    selectedId && activePageItems.some((it) => it.id === selectedId)
      ? items[selectedId] || null
      : null;

  const selectedLayerIndex = useMemo(
    () => (selectedItem ? sortedItems.findIndex((it) => it.id === selectedItem.id) : -1),
    [selectedItem, sortedItems]
  );
  const isSelectedAtFront =
    selectedLayerIndex !== -1 && selectedLayerIndex === sortedItems.length - 1;
  const isSelectedAtBack = selectedLayerIndex === 0;

  // Observe canvas container dimensions so anchored selection toolbar clamps accurately
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const updateSize = () => {
      setCanvasSize({ width: el.clientWidth, height: el.clientHeight });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Measure rendered contextual selection toolbar width for exact horizontal clamping
  useLayoutEffect(() => {
    const el = selectionToolbarRef.current;
    if (!el) return;
    const nextW = Math.round(el.offsetWidth);
    if (nextW > 0 && nextW !== toolbarWidth) {
      setToolbarWidth(nextW);
    }
  }, [
    selectedItem?.id,
    selectedItem?.kind,
    selectedItem?.compact,
    selectedItem?.url,
    selectedItem?.paused,
    selectedItem?.arrowData?.curveType,
    isDraggingItem,
    toolbarWidth,
  ]);

  // Anchor the contextual selection toolbar directly above (or below) the selected element
  const selectionToolbarAnchor = useMemo(() => {
    if (!selectedItem || !canEdit || isDraggingItem) return null;

    let boxX = selectedItem.x;
    let boxY = selectedItem.y;
    let boxW = selectedItem.width;
    let boxH = selectedItem.height;
    if (selectedItem.kind === 'arrow' && selectedItem.arrowData) {
      const geom = computeArrowGeometry(selectedItem.arrowData, items, liveMovedBoxes ?? undefined);
      boxX = geom.bounds.x;
      boxY = geom.bounds.y;
      boxW = geom.bounds.width;
      boxH = geom.bounds.height;
    }

    const viewportKey = `${viewport.x}|${viewport.y}|${viewport.zoom}|${canvasSize.width}|${canvasSize.height}`;
    const boxKey = `${boxX}|${boxY}|${boxW}|${boxH}`;
    const locked = lockedToolbarAnchorRef.current;
    if (
      locked &&
      locked.itemId === selectedItem.id &&
      locked.viewportKey === viewportKey &&
      locked.boxKey === boxKey
    ) {
      return locked.anchor;
    }
    if (locked && (locked.itemId !== selectedItem.id || locked.viewportKey !== viewportKey || locked.boxKey !== boxKey)) {
      lockedToolbarAnchorRef.current = null;
    }

    const rad = ((selectedItem.rotation || 0) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const aabbW = boxW * cos + boxH * sin;
    const aabbH = boxW * sin + boxH * cos;
    const worldCenterX = boxX + boxW / 2;
    const worldCenterY = boxY + boxH / 2;

    const screenCenterX = worldCenterX * viewport.zoom + viewport.x;
    const screenLeft = (worldCenterX - aabbW / 2) * viewport.zoom + viewport.x;
    const screenRight = (worldCenterX + aabbW / 2) * viewport.zoom + viewport.x;
    const screenTop = (worldCenterY - aabbH / 2) * viewport.zoom + viewport.y;
    const screenBottom = (worldCenterY + aabbH / 2) * viewport.zoom + viewport.y;

    // Hide toolbar when the selected element has been panned completely out of view
    if (
      screenRight < -24 ||
      screenLeft > canvasSize.width + 24 ||
      screenBottom < -24 ||
      screenTop > canvasSize.height + 24
    ) {
      return null;
    }

    const TOOLBAR_HEIGHT = 44;
    const GAP = 14;
    const TOP_SAFE = 78;
    const BOTTOM_SAFE = Math.max(TOP_SAFE + TOOLBAR_HEIGHT + 8, canvasSize.height - 92);

    const aboveTop = screenTop - TOOLBAR_HEIGHT - GAP;
    const belowTop = screenBottom + GAP;

    let top: number;
    let placement: 'above' | 'below' | 'clamped';

    if (aboveTop >= TOP_SAFE && aboveTop + TOOLBAR_HEIGHT <= BOTTOM_SAFE) {
      top = aboveTop;
      placement = 'above';
    } else if (belowTop >= TOP_SAFE && belowTop + TOOLBAR_HEIGHT <= BOTTOM_SAFE) {
      top = belowTop;
      placement = 'below';
    } else {
      top = Math.max(TOP_SAFE, Math.min(BOTTOM_SAFE - TOOLBAR_HEIGHT, aboveTop));
      placement = 'clamped';
    }

    const halfW = Math.min(toolbarWidth / 2, Math.max(100, (canvasSize.width - 32) / 2));
    const left = Math.max(halfW + 16, Math.min(canvasSize.width - halfW - 16, screenCenterX));
    const caretOffsetX = Math.max(-halfW + 18, Math.min(halfW - 18, screenCenterX - left));

    return {
      left: Math.round(left),
      top: Math.round(top),
      placement,
      caretOffsetX: Math.round(caretOffsetX),
      tooltipSide: (placement === 'below' ? 'bottom' : 'top') as 'top' | 'bottom',
    };
  }, [
    selectedItem,
    items,
    liveMovedBoxes,
    canEdit,
    isDraggingItem,
    viewport.x,
    viewport.y,
    viewport.zoom,
    canvasSize.width,
    canvasSize.height,
    toolbarWidth,
  ]);

  // Multi-select group bounding box & floating group toolbar anchor
  const multiSelectedItems = useMemo(() => {
    if (selectedIds.size <= 1) return [];
    return activePageItems.filter((it) => selectedIds.has(it.id));
  }, [activePageItems, selectedIds]);

  const multiSelectBounds = useMemo<WorldRect | null>(() => {
    if (multiSelectedItems.length <= 1) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const it of multiSelectedItems) {
      minX = Math.min(minX, it.x);
      minY = Math.min(minY, it.y);
      maxX = Math.max(maxX, it.x + it.width);
      maxY = Math.max(maxY, it.y + it.height);
    }
    return {
      x: minX - 8,
      y: minY - 8,
      width: maxX - minX + 16,
      height: maxY - minY + 16,
    };
  }, [multiSelectedItems]);

  const multiSelectToolbarAnchor = useMemo(() => {
    if (!multiSelectBounds || !canEdit || isDraggingItem || marqueeRect) return null;
    const screenCenterX = (multiSelectBounds.x + multiSelectBounds.width / 2) * viewport.zoom + viewport.x;
    const screenTop = multiSelectBounds.y * viewport.zoom + viewport.y;
    const screenBottom = (multiSelectBounds.y + multiSelectBounds.height) * viewport.zoom + viewport.y;
    const TOOLBAR_HEIGHT = 40;
    const TOP_SAFE = 78;
    const BOTTOM_SAFE = Math.max(TOP_SAFE + TOOLBAR_HEIGHT + 8, canvasSize.height - 92);
    const aboveTop = screenTop - TOOLBAR_HEIGHT - 12;
    const belowTop = screenBottom + 12;
    const top =
      aboveTop >= TOP_SAFE
        ? aboveTop
        : belowTop + TOOLBAR_HEIGHT <= BOTTOM_SAFE
        ? belowTop
        : Math.max(TOP_SAFE, Math.min(BOTTOM_SAFE - TOOLBAR_HEIGHT, aboveTop));
    const halfW = 110;
    const left = Math.max(halfW + 16, Math.min(canvasSize.width - halfW - 16, screenCenterX));
    return { left: Math.round(left), top: Math.round(top) };
  }, [multiSelectBounds, canEdit, isDraggingItem, marqueeRect, viewport.zoom, viewport.x, viewport.y, canvasSize.width, canvasSize.height]);

  const isDarkCanvas = themePreset.mode === 'dark';
  const canvasTooltipTone = isDarkCanvas ? 'canvas-dark' : 'canvas-light';
  const floatingIslandClass = themePreset.islandClass;
  const popoverClass = themePreset.popoverClass;

  const dotStep = Math.max(16, 26 * viewport.zoom);
  const dotColor = themePreset.dotColor;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label={title}
      tabIndex={0}
      data-theme-mode={themePreset.mode}
      onPointerDownCapture={(event) => {
        const target = event.target;
        if (!(target instanceof Element) || target.closest('.mw-whiteboard') !== event.currentTarget) return;
        if (!target.closest('input, textarea, select, button, a, [contenteditable], [tabindex]')) {
          event.currentTarget.focus({ preventScroll: true });
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setSpacePressed(false);
      }}
      className="mw-whiteboard"
      style={{
        backgroundColor: themePreset.bgColor,
        backgroundImage: themePreset.bgImage,
      }}
    >
      <header
        aria-label="Whiteboard controls"
        className="mw-whiteboard-header pointer-events-none absolute inset-x-4 top-4 z-[60] flex items-start justify-between gap-3"
      >
        <div className={`mw-whiteboard-identity pointer-events-auto relative flex min-w-0 items-center gap-2 rounded-2xl border px-2.5 py-1.5 backdrop-blur-xl ${floatingIslandClass}`}>
          <span className="mw-whiteboard-title min-w-0 max-w-36 truncate px-1 text-sm font-semibold" title={title}>{title}</span>
          <WhiteboardBoardSwitcher
            pages={boardPages}
            activePageId={activePageId}
            canEdit={canEdit}
            themePreset={themePreset}
            onSelectPage={handleSelectPage}
            onCreatePage={handleCreatePage}
            onRenamePage={handleRenamePage}
            onDuplicatePage={handleDuplicatePage}
            onDeletePage={handleDeletePage}
            onReorderPages={handleReorderPages}
          />
        </div>

        <div className="mw-whiteboard-header-actions pointer-events-auto relative flex shrink-0 items-start gap-2">
          {canEdit && (
            <div className={`flex items-center gap-1 rounded-2xl border p-1.5 backdrop-blur-xl ${floatingIslandClass}`}>
              <button
                type="button"
                aria-label="Undo"
                disabled={past.length === 0}
                onClick={handleUndo}
                className={`rounded-xl p-2 disabled:opacity-30 ${themePreset.hoverClass}`}
              >
                <Undo2 className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Redo"
                disabled={future.length === 0}
                onClick={handleRedo}
                className={`rounded-xl p-2 disabled:opacity-30 ${themePreset.hoverClass}`}
              >
                <Redo2 className="size-4" />
              </button>
            </div>
          )}

          <div className={`flex items-center gap-1.5 rounded-2xl border p-1.5 backdrop-blur-xl ${floatingIslandClass}`}>
            <button
              type="button"
              aria-label="Search board"
              aria-expanded={searchOpen}
              onClick={() => {
                setBackgroundPickerOpen(false);
                setSearchOpen((open) => !open);
              }}
              className={`cursor-pointer rounded-xl p-2 transition-colors ${searchOpen ? themePreset.activeClass : themePreset.hoverClass}`}
            >
              <Search className="size-4" />
            </button>
            {(controlledTheme === undefined || onThemeChange) && (
              <WhiteboardBackgroundPicker
                themePreset={themePreset}
                open={backgroundPickerOpen}
                onOpenChange={handleBackgroundPickerOpenChange}
                onSelectTheme={(nextTheme) => {
                  if (controlledTheme === undefined) setLocalTheme(nextTheme);
                  onThemeChange?.(nextTheme);
                }}
              />
            )}
          </div>

          <AnimatePresence>
            {searchOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                transition={{ duration: 0.14 }}
                className={`absolute right-0 top-full z-[55] mt-2.5 flex w-max max-w-[calc(100cqw-2rem)] items-center gap-1.5 rounded-2xl border px-3 py-1.5 shadow-2xl backdrop-blur-xl ${floatingIslandClass}`}
              >
                <Search className={`size-3.5 ${themePreset.mutedTextClass}`} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setActiveMatchIdx(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchMatches.length > 0) {
                      e.preventDefault();
                      setActiveMatchIdx((i) =>
                        e.shiftKey
                          ? (i - 1 + searchMatches.length) % searchMatches.length
                          : (i + 1) % searchMatches.length
                      );
                    }
                  }}
                  placeholder="Search text, links, notes…"
                  className="w-44 min-w-0 bg-transparent text-xs focus:outline-none"
                />
                {searchQuery.trim() && (
                  <span className={`text-[11px] tabular-nums ${themePreset.mutedTextClass}`}>
                    {searchMatches.length > 0
                      ? `${(activeMatchIdx % searchMatches.length) + 1}/${searchMatches.length}`
                      : '0'}
                  </span>
                )}
                <button
                  type="button"
                  disabled={searchMatches.length === 0}
                  onClick={() =>
                    setActiveMatchIdx(
                      (i) => (i - 1 + searchMatches.length) % Math.max(1, searchMatches.length)
                    )
                  }
                  aria-label="Previous match"
                  className={`grid size-6 cursor-pointer place-items-center rounded-md transition-colors disabled:opacity-30 ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  disabled={searchMatches.length === 0}
                  onClick={() =>
                    setActiveMatchIdx((i) => (i + 1) % Math.max(1, searchMatches.length))
                  }
                  aria-label="Next match"
                  className={`grid size-6 cursor-pointer place-items-center rounded-md transition-colors disabled:opacity-30 ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <ChevronDown className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  aria-label="Close search"
                  className={`grid size-6 cursor-pointer place-items-center rounded-md transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <X className="size-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      {/* Infinite Pan & Zoom Canvas */}
      <div
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        className={`relative flex-1 overflow-hidden ${
          tool === 'hand' || spacePressed
            ? 'cursor-grab active:cursor-grabbing'
            : tool === 'pencil' || tool === 'arrow'
            ? 'cursor-crosshair'
            : 'cursor-default'
        }`}
        style={{
          backgroundImage: `radial-gradient(${dotColor} 1.3px, transparent 1.3px)`,
          backgroundSize: `${dotStep}px ${dotStep}px`,
          backgroundPosition: `${viewport.x % dotStep}px ${viewport.y % dotStep}px`,
        }}
      >
        {/* World Layer */}
        <div
          className="pointer-events-none absolute left-0 top-0 origin-top-left"
          style={{
            transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
          }}
        >
          {sortedItems.map((item) => {
            const isSelected = selectedIds.has(item.id);
            const isEditing = canEdit && editingTextId === item.id;
            const isInteractive = interactiveEmbedId === item.id;
            const isSearchMatch = searchMatchIdSet.has(item.id);
            const effectiveArrowData =
              item.kind === 'arrow'
                ? liveArrowEdit?.id === item.id
                  ? liveArrowEdit.arrowData
                  : item.arrowData
                : undefined;
            const arrowGeom =
              item.kind === 'arrow' && effectiveArrowData
                ? computeArrowGeometry(effectiveArrowData, items, liveMovedBoxes ?? undefined)
                : null;
            const renderX = arrowGeom ? arrowGeom.bounds.x : item.x;
            const renderY = arrowGeom ? arrowGeom.bounds.y : item.y;
            const renderW = arrowGeom ? arrowGeom.bounds.width : item.width;
            const renderH = arrowGeom ? arrowGeom.bounds.height : item.height;

            return (
              <div
                key={item.id}
                ref={(el) => {
                  if (el) itemDomRefs.current.set(item.id, el);
                  else itemDomRefs.current.delete(item.id);
                }}
                onPointerDown={(e) => {
                  if (tool === 'pencil' || tool === 'arrow' || item.kind === 'arrow') return;
                  if (item.kind !== 'youtube' && item.kind !== 'widget') {
                    handleItemPointerDown(e, item, 'move');
                  } else {
                    e.stopPropagation();
                    if (e.shiftKey) {
                      setSelectedIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      });
                    } else if (!selectedIds.has(item.id)) {
                      setSelectedId(item.id);
                    }
                    setActivePopover(null);
                  }
                }}
                onDoubleClick={(e) => {
                  if (tool === 'pencil' || tool === 'arrow' || item.kind === 'arrow') return;
                  e.stopPropagation();
                  if (!canEdit) return;
                  if (item.kind === 'text' || item.kind === 'sticky' || item.kind === 'shape') {
                    setEditingTextId(item.id);
                  } else if (item.kind === 'youtube') {
                    setInteractiveEmbedId(item.id);
                  }
                }}
                style={{
                  transform: `translate3d(${renderX}px, ${renderY}px, 0) rotate(${item.rotation || 0}deg)`,
                  width: renderW,
                  height: renderH,
                  zIndex: item.zIndex,
                  willChange: isSelected ? 'transform' : undefined,
                }}
                className={`${
                  tool === 'pencil' || tool === 'arrow' || item.kind === 'arrow'
                    ? 'pointer-events-none'
                    : 'pointer-events-auto'
                } absolute left-0 top-0 group ${
                  !isSelected && isSearchMatch && item.kind !== 'arrow'
                    ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-transparent rounded-xl'
                    : ''
                }`}
              >

                {/* ITEM KIND: TEXT */}
                {item.kind === 'text' && (
                  <div
                    className={`flex h-full w-full flex-col rounded-xl px-3 py-2 transition-colors ${
                      isSelected || isEditing
                        ? isDarkCanvas
                          ? 'bg-slate-900/55 border border-white/15'
                          : 'bg-white/75 border border-slate-300/80'
                        : 'border border-transparent hover:border-slate-400/35'
                    }`}
                  >
                    {isEditing && canEdit ? (
                      <textarea
                        ref={(el) => {
                          if (el && document.activeElement !== el) {
                            el.focus({ preventScroll: true });
                            const len = el.value.length;
                            el.setSelectionRange(len, len);
                          }
                        }}
                        value={item.text || ''}
                        maxLength={4000}
                        onPointerDown={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => e.stopPropagation()}
                        onWheel={(e) => e.stopPropagation()}
                        onChange={(e) => updateItem(item.id, { text: e.target.value })}
                        onBlur={() => setEditingTextId(null)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
                            e.preventDefault();
                            setEditingTextId(null);
                          }
                        }}
                        placeholder="Type text…"
                        style={{
                          color: item.color || (isDarkCanvas ? '#f8fafc' : '#0f172a'),
                          textAlign: item.textAlign || 'left',
                        }}
                        className={`h-full w-full resize-none overflow-y-auto bg-transparent focus:outline-none select-text ${
                          FONT_SIZE_CLASSES[item.fontSize || 'md']
                        } ${
                          item.fontWeight === 'bold'
                            ? 'font-bold'
                            : item.fontWeight === 'semibold'
                            ? 'font-semibold'
                            : 'font-normal'
                        }`}
                      />
                    ) : (
                      <div
                        style={{
                          color: item.color || (isDarkCanvas ? '#f8fafc' : '#0f172a'),
                          textAlign: item.textAlign || 'left',
                        }}
                        className={`h-full w-full overflow-hidden whitespace-pre-wrap break-words ${
                          FONT_SIZE_CLASSES[item.fontSize || 'md']
                        } ${
                          item.fontWeight === 'bold'
                            ? 'font-bold'
                            : item.fontWeight === 'semibold'
                            ? 'font-semibold'
                            : 'font-normal'
                        }`}
                      >
                        {item.text || (
                          <span className="opacity-45">Double-click to type…</span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ITEM KIND: STICKY NOTE */}
                {item.kind === 'sticky' && (() => {
                  const pal = getStickyPalette(item.color);
                  return (
                    <div
                      style={{
                        backgroundColor: pal.bg,
                        borderColor: pal.border,
                        color: pal.text,
                      }}
                      className="flex h-full w-full flex-col rounded-xl border p-4 shadow-lg"
                    >
                      <div className="mb-1.5 flex shrink-0 items-center justify-between opacity-50">
                        <GripHorizontal className="size-3.5" />
                        <span className="text-[10px] font-semibold uppercase tracking-wider">
                          Note
                        </span>
                      </div>
                      {isEditing && canEdit ? (
                        <textarea
                          ref={(el) => {
                            if (el && document.activeElement !== el) {
                              el.focus({ preventScroll: true });
                              const len = el.value.length;
                              el.setSelectionRange(len, len);
                            }
                          }}
                          value={item.text || ''}
                          maxLength={4000}
                          onPointerDown={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                          onWheel={(e) => e.stopPropagation()}
                          onChange={(e) => updateItem(item.id, { text: e.target.value })}
                          onBlur={() => setEditingTextId(null)}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
                              e.preventDefault();
                              setEditingTextId(null);
                            }
                          }}
                          placeholder="Write a sticky note…"
                          className="min-h-0 flex-1 resize-none overflow-y-auto bg-transparent text-sm leading-relaxed focus:outline-none select-text placeholder:opacity-55"
                        />
                      ) : (
                        <div className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed">
                          {item.text || (
                            <span className="opacity-50">Double-click to write…</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* ITEM KIND: IMAGE */}
                {item.kind === 'image' && (() => {
                  const safeImgSrc = sanitizeImageUrl(item.url);
                  return (
                    <div
                      className={`relative flex h-full w-full flex-col overflow-hidden rounded-xl border ${themePreset.cardSurfaceClass}`}
                    >
                      {safeImgSrc ? (
                        <img
                          src={safeImgSrc}
                          alt={item.title || 'Board image'}
                          draggable={false}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-contain ${
                            isDarkCanvas ? 'bg-black/25' : 'bg-black/3'
                          }`}
                        />
                      ) : (
                        <div
                          className={`flex flex-1 items-center justify-center text-xs ${themePreset.mutedTextClass}`}
                        >
                          Image unavailable
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* ITEM KIND: WEB LINK PREVIEW CARD (THUMBNAIL / ICON) */}
                {item.kind === 'browser' && (
                  <WhiteboardLinkCard
                    item={item}
                    isLoading={loadingPreviewIds.has(item.id)}
                    themePreset={themePreset}
                  />
                )}

                {/* ITEM KIND: YOUTUBE PLAYER */}
                {item.kind === 'youtube' && (() => {
                  const safeVideoId = sanitizeYouTubeVideoId(item.videoId);
                  return (
                    <div
                      className={`flex h-full w-full flex-col overflow-hidden rounded-xl border bg-slate-950 shadow-xl ${themePreset.borderClass}`}
                    >
                      <div
                        onPointerDown={(e) => handleItemPointerDown(e, item, 'move')}
                        className="flex h-9 shrink-0 cursor-grab items-center justify-between gap-2 border-b border-white/10 bg-slate-900 px-3 text-slate-200 active:cursor-grabbing"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-xs font-semibold">
                          <span className="grid size-5 shrink-0 place-items-center rounded bg-red-600 text-white">
                            <Play className="size-3 fill-current" />
                          </span>
                          <span className="truncate">{item.title || 'YouTube Video'}</span>
                        </span>
                        {safeVideoId && (
                          <a
                            href={`https://www.youtube.com/watch?v=${safeVideoId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onPointerDown={(e) => e.stopPropagation()}
                            title="Watch on YouTube"
                            className="grid size-6 shrink-0 place-items-center rounded hover:bg-white/10"
                          >
                            <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>

                      <div
                        className="relative flex-1 bg-black"
                        data-embed-interactive={isInteractive ? 'true' : undefined}
                      >
                        {safeVideoId ? (
                          <iframe
                            src={`https://www.youtube-nocookie.com/embed/${safeVideoId}?rel=0`}
                            title={item.title || 'YouTube video player'}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                            referrerPolicy="strict-origin-when-cross-origin"
                            className={`h-full w-full border-0 ${
                              isInteractive ? 'pointer-events-auto' : 'pointer-events-none'
                            }`}
                          />
                        ) : null}

                        {!isInteractive && (
                          <button
                            type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => setInteractiveEmbedId(item.id)}
                          aria-label="Play YouTube video"
                          className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/20 transition-colors hover:bg-black/35"
                        >
                          <span className="flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xl">
                            <Play className="size-3.5 fill-current" />
                            <span>Play Video</span>
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })()}

                {/* ITEM KIND: BUILT-IN STICKER, BUILT-IN LUCIDE ICON, OR EXTERNAL VECTOR ICON */}
                {item.kind === 'sticker' && (() => {
                  const builtInIcon = item.stickerIcon ? getBuiltInIconById(item.stickerIcon) : null;
                  const defaultIconColor = isDarkCanvas ? '#f1f5f9' : '#1e293b';
                  const resolvedIconColor = item.color || defaultIconColor;
                  const onlineSvgUrl =
                    !builtInIcon && item.stickerIcon
                      ? getIconifySvgUrl(
                          item.stickerIcon,
                          isMulticolorIconifyId(item.stickerIcon) ? undefined : resolvedIconColor
                        )
                      : null;
                  const stickerDef = !builtInIcon && !onlineSvgUrl ? getStickerById(item.stickerId) : null;
                  const BuiltInIconComp = builtInIcon?.component;
                  return (
                    <div className="flex h-full w-full cursor-grab items-center justify-center active:cursor-grabbing">
                      {BuiltInIconComp ? (
                        <BuiltInIconComp
                          aria-label={item.title || builtInIcon.label}
                          strokeWidth={1.75}
                          style={{ color: resolvedIconColor }}
                          className="h-full w-full p-1 drop-shadow-sm"
                        />
                      ) : onlineSvgUrl ? (
                        <img
                          src={onlineSvgUrl}
                          alt={item.title || 'Icon'}
                          draggable={false}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain drop-shadow-sm"
                        />
                      ) : stickerDef ? (
                        stickerDef.render()
                      ) : null}
                    </div>
                  );
                })()}

                {/* ITEM KIND: HIGH-PERFORMANCE ANIMATED GIF */}
                {item.kind === 'gif' && (() => {
                  const playback = gifPlaybackMap.get(item.id) || {
                    isVisible: true,
                    withinBudget: true,
                  };
                  return (
                    <WhiteboardGifItem
                      item={item}
                      giphy={media?.giphy}
                      isVisibleInViewport={playback.isVisible}
                      isCanvasTransforming={isCanvasTransforming}
                      isWithinActiveBudget={playback.withinBudget}
                      isSelected={isSelected}
                      canEdit={canEdit}
                      themePreset={themePreset}
                      onToggleManualPause={() =>
                        updateItem(
                          item.id,
                          { paused: !item.paused },
                          { recordUndo: true }
                        )
                      }
                    />
                  );
                })()}

                {/* ITEM KIND: STRAIGHT OR CURVED CONNECTOR ARROW */}
                {item.kind === 'arrow' && effectiveArrowData && arrowGeom && (() => {
                  const strokeColor = item.strokeColor || '#4f46e5';
                  const strokeWidth = item.strokeWidth ?? 3;
                  const dash = getArrowStrokeDasharray(effectiveArrowData.strokeStyle, strokeWidth);
                  const headStyle = effectiveArrowData.headStyle || 'end';
                  const showEndHead = headStyle === 'end' || headStyle === 'both';
                  const showStartHead = headStyle === 'both';

                  return (
                    <div className="pointer-events-none relative h-full w-full">
                      <svg
                        width="100%"
                        height="100%"
                        viewBox={`0 0 ${arrowGeom.bounds.width} ${arrowGeom.bounds.height}`}
                        className="pointer-events-none h-full w-full overflow-visible"
                      >
                        {/* Search match halo */}
                        {!isSelected && isSearchMatch && (
                          <path
                            d={arrowGeom.svgPathLocal}
                            fill="none"
                            stroke="#fbbf24"
                            strokeOpacity={0.5}
                            strokeWidth={strokeWidth + 8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                        {/* Invisible wide hit target so arrows are easy to grab without blocking underlying cards */}
                        <path
                          d={arrowGeom.svgPathLocal}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={Math.max(18, strokeWidth + 14)}
                          strokeLinecap="round"
                          onPointerDown={(e) => handleItemPointerDown(e, item, 'move')}
                          onDoubleClick={(e) => {
                            if (tool === 'pencil' || tool === 'arrow' || !canEdit) return;
                            e.stopPropagation();
                            setSelectedId(item.id);
                            setEditingTextId(item.id);
                          }}
                          className={
                            tool === 'pencil' || tool === 'arrow'
                              ? 'pointer-events-none'
                              : 'pointer-events-auto cursor-grab active:cursor-grabbing'
                          }
                        />
                        {/* Visible arrow path */}
                        <path
                          d={arrowGeom.svgPathLocal}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={strokeWidth}
                          strokeDasharray={dash}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {showEndHead && (
                          <path
                            d={buildArrowHeadPath(
                              arrowGeom.localEnd.x,
                              arrowGeom.localEnd.y,
                              arrowGeom.endAngle,
                              strokeWidth
                            )}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={strokeWidth}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                        {showStartHead && (
                          <path
                            d={buildArrowHeadPath(
                              arrowGeom.localStart.x,
                              arrowGeom.localStart.y,
                              arrowGeom.startAngle,
                              strokeWidth
                            )}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={strokeWidth}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                      </svg>

                      {/* Optional inline centered label */}
                      {(isEditing || Boolean(item.text?.trim())) && (
                        <div
                          style={{
                            left: arrowGeom.localMid.x,
                            top: arrowGeom.localMid.y,
                          }}
                          className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
                        >
                          {isEditing && canEdit ? (
                            <input
                              type="text"
                              autoFocus
                              maxLength={80}
                              value={item.text || ''}
                              onPointerDown={(e) => e.stopPropagation()}
                              onDoubleClick={(e) => e.stopPropagation()}
                              onChange={(e) => updateItem(item.id, { text: e.target.value })}
                              onBlur={() => setEditingTextId(null)}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter' || e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingTextId(null);
                                }
                              }}
                              placeholder="Label…"
                              className={`w-32 rounded-lg border px-2 py-0.5 text-center text-xs font-medium shadow-sm focus:outline-none select-text ${themePreset.inputClass}`}
                            />
                          ) : (
                            <span
                              onPointerDown={(e) => handleItemPointerDown(e, item, 'move')}
                              onDoubleClick={(e) => {
                                if (!canEdit) return;
                                e.stopPropagation();
                                setSelectedId(item.id);
                                setEditingTextId(item.id);
                              }}
                              className={`block max-w-44 truncate rounded-lg border px-2 py-0.5 text-center text-xs font-medium shadow-xs ${themePreset.cardSurfaceClass}`}
                            >
                              {item.text}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* ITEM KIND: GEOMETRIC SHAPE */}
                {item.kind === 'shape' && (
                  <WhiteboardShapeItem
                    item={item}
                    isEditing={isEditing}
                    canEdit={canEdit}
                    isDarkCanvas={isDarkCanvas}
                    onTextChange={(nextText) => updateItem(item.id, { text: nextText })}
                    onStopEditing={() => setEditingTextId(null)}
                  />
                )}

                {/* ITEM KIND: SMOOTH FREEHAND DRAWING */}
                {item.kind === 'drawing' && item.svgPath && (
                  <svg
                    width="100%"
                    height="100%"
                    viewBox={`0 0 ${item.viewBoxWidth || item.width} ${item.viewBoxHeight || item.height}`}
                    preserveAspectRatio="none"
                    className="h-full w-full overflow-visible"
                  >
                    <path
                      d={item.svgPath}
                      fill="none"
                      stroke={item.strokeColor || (isDarkCanvas ? '#f8fafc' : '#0f172a')}
                      strokeWidth={item.strokeWidth ?? 5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                )}

                {/* ITEM KIND: CLASSROOM & GROUP DYNAMICS WIDGET */}
                {item.kind === 'widget' && (
                  <WhiteboardWidgetCard
                    item={item}
                    canEdit={canEdit}
                    themePreset={themePreset}
                    onUpdateWidgetData={(nextData) =>
                      updateItem(item.id, { widgetData: nextData })
                    }
                    onDragStartPointerDown={(e) => handleItemPointerDown(e, item, 'move')}
                    onSelectWidget={() => {
                      setSelectedId(item.id);
                      setActivePopover(null);
                    }}
                  />
                )}

              </div>
            );
          })}

          {/* Multi-Select Individual Outlines Overlay (renders above all items without altering zIndex) */}
          {multiSelectedItems.length > 1 &&
            !isDraggingItem &&
            multiSelectedItems.map((item) => (
              <div
                key={`sel-outline-${item.id}`}
                className="pointer-events-none absolute left-0 top-0 rounded-xl ring-2 ring-indigo-500 ring-offset-2 ring-offset-transparent"
                style={{
                  transform: `translate3d(${item.x}px, ${item.y}px, 0) rotate(${item.rotation || 0}deg)`,
                  width: item.width,
                  height: item.height,
                  zIndex: 99984,
                }}
              />
            ))}

          {/* Top-Layer Single Selection Frame & 8-Direction Resize Handles (keeps element at true zIndex) */}
          {selectedItem && selectedItem.kind !== 'arrow' && (
            <div
              ref={selectionOverlayDomRef}
              className="pointer-events-none absolute left-0 top-0 rounded-xl ring-2 ring-indigo-500 ring-offset-2 ring-offset-transparent"
              style={{
                transform: `translate3d(${selectedItem.x}px, ${selectedItem.y}px, 0) rotate(${selectedItem.rotation || 0}deg)`,
                width: selectedItem.width,
                height: selectedItem.height,
                zIndex: 99985,
                willChange: isDraggingItem ? 'transform, width, height' : undefined,
              }}
            >
              {canEdit && editingTextId !== selectedItem.id && tool !== 'pencil' && tool !== 'arrow' && (
                <>
                  {/* 4 Edge Border Resize Strips */}
                  <div
                    onPointerDown={(e) => handleItemPointerDown(e, selectedItem, 'resize', 'n')}
                    title="Drag top edge to resize"
                    className="pointer-events-auto absolute -top-1.5 left-3 right-3 z-20 h-3 cursor-ns-resize"
                  />
                  <div
                    onPointerDown={(e) => handleItemPointerDown(e, selectedItem, 'resize', 's')}
                    title="Drag bottom edge to resize"
                    className="pointer-events-auto absolute -bottom-1.5 left-3 right-3 z-20 h-3 cursor-ns-resize"
                  />
                  <div
                    onPointerDown={(e) => handleItemPointerDown(e, selectedItem, 'resize', 'w')}
                    title="Drag left edge to resize"
                    className="pointer-events-auto absolute -left-1.5 bottom-3 top-3 z-20 w-3 cursor-ew-resize"
                  />
                  <div
                    onPointerDown={(e) => handleItemPointerDown(e, selectedItem, 'resize', 'e')}
                    title="Drag right edge to resize"
                    className="pointer-events-auto absolute -right-1.5 bottom-3 top-3 z-20 w-3 cursor-ew-resize"
                  />

                  {/* 4 Corner Resize Handles */}
                  <div
                    onPointerDown={(e) => handleItemPointerDown(e, selectedItem, 'resize', 'nw')}
                    title="Drag corner to resize"
                    className="pointer-events-auto absolute -left-2 -top-2 z-30 size-3.5 cursor-nwse-resize rounded-full border-2 border-white bg-indigo-600 shadow-md"
                  />
                  <div
                    onPointerDown={(e) => handleItemPointerDown(e, selectedItem, 'resize', 'ne')}
                    title="Drag corner to resize"
                    className="pointer-events-auto absolute -right-2 -top-2 z-30 size-3.5 cursor-nesw-resize rounded-full border-2 border-white bg-indigo-600 shadow-md"
                  />
                  <div
                    onPointerDown={(e) => handleItemPointerDown(e, selectedItem, 'resize', 'sw')}
                    title="Drag corner to resize"
                    className="pointer-events-auto absolute -bottom-2 -left-2 z-30 size-3.5 cursor-nesw-resize rounded-full border-2 border-white bg-indigo-600 shadow-md"
                  />
                  <div
                    onPointerDown={(e) => handleItemPointerDown(e, selectedItem, 'resize', 'se')}
                    title="Drag corner to resize"
                    className="pointer-events-auto absolute -bottom-2 -right-2 z-30 size-3.5 cursor-nwse-resize rounded-full border-2 border-white bg-indigo-600 shadow-md"
                  />

                  {/* Direct Canvas Rotation Handle (bottom center stem + knob) */}
                  {isRotatableKind(selectedItem.kind) && (
                    <div className="pointer-events-none absolute -bottom-10 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
                      <div className="h-3.5 w-0.5 bg-indigo-500/80" />
                      <button
                        type="button"
                        onPointerDown={(e) => handleItemPointerDown(e, selectedItem, 'rotate')}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          lockedToolbarAnchorRef.current = null;
                          updateItem(selectedItem.id, { rotation: 0 }, { recordUndo: true });
                        }}
                        aria-label="Drag to rotate (double-click to reset)"
                        title="Drag to rotate (Shift: 15° snap · Double-click: reset 0°)"
                        className="pointer-events-auto grid size-6 cursor-grab place-items-center rounded-full border-2 border-white bg-indigo-600 text-white shadow-md transition-transform hover:scale-110 active:cursor-grabbing"
                      >
                        <RotateCw className="size-3" />
                      </button>
                      {liveRotateAngle !== null && (
                        <span
                          style={{ transform: `rotate(${-liveRotateAngle}deg)` }}
                          className="pointer-events-none mt-1.5 rounded-md bg-slate-900/95 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white shadow-md ring-1 ring-white/15"
                        >
                          {liveRotateAngle}°
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Top-Layer Arrow Control Handles (start, curve midpoint, end — keeps arrow at true zIndex) */}
          {selectedItem &&
            selectedItem.kind === 'arrow' &&
            selectedItem.arrowData &&
            (() => {
              const effArrow =
                liveArrowEdit?.id === selectedItem.id
                  ? liveArrowEdit.arrowData
                  : selectedItem.arrowData;
              const geom = computeArrowGeometry(effArrow, items, liveMovedBoxes ?? undefined);
              const invScale = 1 / Math.max(0.4, Math.min(1.8, viewport.zoom));
              return (
                <div
                  className="pointer-events-none absolute left-0 top-0"
                  style={{ zIndex: 99985 }}
                >
                  <svg
                    className="pointer-events-none absolute left-0 top-0 overflow-visible"
                    width="1"
                    height="1"
                  >
                    <path
                      d={geom.svgPathWorld}
                      fill="none"
                      stroke="#6366f1"
                      strokeOpacity={0.35}
                      strokeWidth={(selectedItem.strokeWidth ?? 3) + 5}
                      strokeLinecap="round"
                    />
                    {geom.isCurved && (
                      <line
                        x1={(geom.start.x + geom.end.x) / 2}
                        y1={(geom.start.y + geom.end.y) / 2}
                        x2={geom.mid.x}
                        y2={geom.mid.y}
                        stroke="#6366f1"
                        strokeOpacity={0.45}
                        strokeWidth={1.25 * invScale}
                        strokeDasharray={`${3 * invScale} ${3 * invScale}`}
                      />
                    )}
                  </svg>

                  {canEdit && tool !== 'pencil' && tool !== 'arrow' && (
                    <>
                      {/* Start Endpoint Handle */}
                      <button
                        type="button"
                        onPointerDown={(e) => handleArrowHandlePointerDown(e, selectedItem, 'start')}
                        title={
                          effArrow.startBinding
                            ? 'Start point (snapped — drag to move or detach)'
                            : 'Drag start point'
                        }
                        aria-label="Drag arrow start point"
                        style={{
                          transform: `translate3d(${geom.start.x}px, ${geom.start.y}px, 0) translate(-50%, -50%) scale(${invScale})`,
                        }}
                        className={`pointer-events-auto absolute left-0 top-0 size-4 cursor-grab rounded-full border-2 border-white shadow-md active:cursor-grabbing ${
                          effArrow.startBinding ? 'bg-emerald-500' : 'bg-indigo-600'
                        }`}
                      />

                      {/* Curve Midpoint Handle (drag to bend; double-click to straighten) */}
                      <button
                        type="button"
                        onPointerDown={(e) => handleArrowHandlePointerDown(e, selectedItem, 'curve')}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          if (!selectedItem.arrowData) return;
                          const nextData: WhiteboardArrowData = {
                            ...selectedItem.arrowData,
                            curveType: 'straight',
                            curveOffset: 0,
                          };
                          const nextGeom = computeArrowGeometry(nextData, itemsRef.current);
                          updateItem(
                            selectedItem.id,
                            {
                              x: nextGeom.bounds.x,
                              y: nextGeom.bounds.y,
                              width: nextGeom.bounds.width,
                              height: nextGeom.bounds.height,
                              arrowData: nextData,
                            },
                            { recordUndo: true }
                          );
                        }}
                        title="Drag to bend curve · Double-click to straighten"
                        aria-label="Adjust arrow curve"
                        style={{
                          transform: `translate3d(${geom.mid.x}px, ${geom.mid.y}px, 0) translate(-50%, -50%) scale(${invScale})`,
                        }}
                        className="pointer-events-auto absolute left-0 top-0 size-3.5 cursor-move rounded-full border-2 border-indigo-600 bg-white shadow-md"
                      />

                      {/* End Endpoint Handle */}
                      <button
                        type="button"
                        onPointerDown={(e) => handleArrowHandlePointerDown(e, selectedItem, 'end')}
                        title={
                          effArrow.endBinding
                            ? 'End point (snapped — drag to move or detach)'
                            : 'Drag end point'
                        }
                        aria-label="Drag arrow end point"
                        style={{
                          transform: `translate3d(${geom.end.x}px, ${geom.end.y}px, 0) translate(-50%, -50%) scale(${invScale})`,
                        }}
                        className={`pointer-events-auto absolute left-0 top-0 size-4 cursor-grab rounded-full border-2 border-white shadow-md active:cursor-grabbing ${
                          effArrow.endBinding ? 'bg-emerald-500' : 'bg-indigo-600'
                        }`}
                      />
                    </>
                  )}
                </div>
              );
            })()}

          {/* Magnetic Anchor Ports Overlay (while hovering connectable element in Arrow mode or dragging arrow endpoint) */}
          {arrowHoverSnap && items[arrowHoverSnap.itemId] && (() => {
            const targetItem = items[arrowHoverSnap.itemId];
            const anchors = getElementAnchorPoints(targetItem);
            const invScale = 1 / Math.max(0.4, Math.min(1.8, viewport.zoom));
            return (
              <div
                className="pointer-events-none absolute left-0 top-0"
                style={{ zIndex: 99988 }}
              >
                {anchors.map((a) => {
                  const isSnapped = a.anchor === arrowHoverSnap.anchor;
                  return (
                    <div
                      key={a.anchor}
                      style={{
                        transform: `translate3d(${a.x}px, ${a.y}px, 0) translate(-50%, -50%) scale(${invScale})`,
                      }}
                      className={`absolute left-0 top-0 rounded-full border-2 border-white shadow-sm transition-transform ${
                        isSnapped
                          ? 'size-4 bg-emerald-500 ring-4 ring-emerald-500/30'
                          : 'size-2.5 bg-indigo-500/75'
                      }`}
                    />
                  );
                })}
              </div>
            );
          })()}

          {/* Live Arrow Creation Preview */}
          {liveArrowDraft && (() => {
            const geom = computeArrowGeometry(liveArrowDraft, items);
            return (
              <svg
                className="pointer-events-none absolute left-0 top-0 overflow-visible"
                width="1"
                height="1"
                style={{ zIndex: 99989 }}
              >
                <path
                  d={geom.svgPathWorld}
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={buildArrowHeadPath(geom.end.x, geom.end.y, geom.endAngle, 3)}
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            );
          })()}

          {/* Multi-Select Group Bounding Box */}
          {multiSelectBounds && !isDraggingItem && (
            <div
              className="pointer-events-none absolute left-0 top-0 rounded-2xl border border-dashed border-indigo-500/80 bg-indigo-500/[0.04]"
              style={{
                transform: `translate3d(${multiSelectBounds.x}px, ${multiSelectBounds.y}px, 0)`,
                width: multiSelectBounds.width,
                height: multiSelectBounds.height,
                zIndex: 99990,
              }}
            />
          )}

          {/* Marquee Box Selection Rectangle */}
          {marqueeRect && (
            <div
              className="pointer-events-none absolute left-0 top-0 rounded-lg border border-indigo-500 bg-indigo-500/12"
              style={{
                transform: `translate3d(${marqueeRect.x}px, ${marqueeRect.y}px, 0)`,
                width: marqueeRect.width,
                height: marqueeRect.height,
                borderWidth: `${Math.max(1, 1.5 / viewport.zoom)}px`,
                zIndex: 99995,
              }}
            />
          )}

          {/* Smart Alignment Snap Guide Lines */}
          {snapGuides.length > 0 && (
            <svg
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
              width="1"
              height="1"
              style={{ zIndex: 99998 }}
            >
              {snapGuides.map((g, idx) => {
                const sw = 1.25 / Math.max(0.35, viewport.zoom);
                const dash = `${4 / Math.max(0.35, viewport.zoom)} ${3 / Math.max(0.35, viewport.zoom)}`;
                const r = 2.6 / Math.max(0.35, viewport.zoom);
                const x1 = g.orientation === 'v' ? g.pos : g.from;
                const y1 = g.orientation === 'v' ? g.from : g.pos;
                const x2 = g.orientation === 'v' ? g.pos : g.to;
                const y2 = g.orientation === 'v' ? g.to : g.pos;
                return (
                  <g key={`${g.orientation}-${idx}`}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#6366f1"
                      strokeWidth={sw}
                      strokeDasharray={dash}
                    />
                    <circle cx={x1} cy={y1} r={r} fill="#6366f1" />
                    <circle cx={x2} cy={y2} r={r} fill="#6366f1" />
                  </g>
                );
              })}
            </svg>
          )}

          {/* Live Smooth Rounded Pencil Stroke Preview */}
          {liveStrokePath && (
            <svg
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
              width="1"
              height="1"
              style={{ zIndex: 99999 }}
            >
              <path
                d={liveStrokePath}
                fill="none"
                stroke={pencilColor}
                strokeWidth={pencilWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>

        {/* Multi-Select Group Action Bar */}
        <AnimatePresence>
          {multiSelectedItems.length > 1 && multiSelectToolbarAnchor && canEdit && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                left: multiSelectToolbarAnchor.left,
                top: multiSelectToolbarAnchor.top,
              }}
              className="pointer-events-none absolute z-30 -translate-x-1/2"
            >
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.96 }}
                transition={{ duration: 0.14 }}
                className={`pointer-events-auto flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 backdrop-blur-xl ${floatingIslandClass}`}
              >
                <span className={`whitespace-nowrap text-xs font-semibold tabular-nums ${themePreset.mutedTextClass}`}>
                  {multiSelectedItems.length} selected
                </span>
                <div className={`h-4 w-px ${themePreset.dividerClass}`} />
                <Tooltip content="Duplicate group (Ctrl+D)" side="top" tone={canvasTooltipTone}>
                  <button
                    type="button"
                    onClick={duplicateSelectedItems}
                    aria-label="Duplicate selected elements"
                    className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-medium whitespace-nowrap transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                  >
                    <Copy className="size-3.5" />
                    <span>Copy</span>
                  </button>
                </Tooltip>
                <Tooltip content="Delete group (Del)" side="top" tone={canvasTooltipTone}>
                  <button
                    type="button"
                    onClick={deleteSelectedItems}
                    aria-label="Delete selected elements"
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-medium whitespace-nowrap text-rose-500 transition-colors hover:bg-rose-500/15"
                  >
                    <Trash2 className="size-3.5" />
                    <span>Delete</span>
                  </button>
                </Tooltip>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Contextual Floating Selection Toolbar (anchored directly to selected element) */}
        <AnimatePresence>
          {selectedItem && canEdit && selectionToolbarAnchor && (
            <div
              key={selectedItem.id}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                left: selectionToolbarAnchor.left,
                top: selectionToolbarAnchor.top,
              }}
              className="pointer-events-none absolute z-30 -translate-x-1/2"
            >
              <motion.div
                ref={selectionToolbarRef}
                initial={{
                  opacity: 0,
                  y: selectionToolbarAnchor.placement === 'below' ? -6 : 6,
                  scale: 0.96,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: selectionToolbarAnchor.placement === 'below' ? -4 : 4,
                  scale: 0.96,
                }}
                transition={{ duration: 0.14 }}
                className={`pointer-events-auto relative flex items-center gap-1 rounded-2xl border px-2.5 py-1.5 backdrop-blur-xl ${floatingIslandClass}`}
              >
                {/* Directional pointer caret connecting toolbar to the selected element */}
                {selectionToolbarAnchor.placement !== 'clamped' && (
                  <svg
                    aria-hidden="true"
                    width="12"
                    height="6"
                    viewBox="0 0 12 6"
                    style={{
                      left: `calc(50% + ${selectionToolbarAnchor.caretOffsetX}px)`,
                    }}
                    className={`pointer-events-none absolute -translate-x-1/2 ${
                      selectionToolbarAnchor.placement === 'above'
                        ? '-bottom-[6px]'
                        : '-top-[6px] rotate-180'
                    }`}
                  >
                    <path
                      d="M0 0L6 6L12 0Z"
                      fill={
                        themePreset.id === 'paper' || themePreset.id === 'ice'
                          ? 'rgba(255, 255, 255, 0.96)'
                          : themePreset.id === 'sand'
                          ? 'rgba(255, 253, 249, 0.96)'
                          : themePreset.id === 'midnight'
                          ? 'rgba(11, 18, 36, 0.94)'
                          : themePreset.id === 'charcoal'
                          ? 'rgba(24, 24, 27, 0.94)'
                          : 'rgba(15, 23, 42, 0.94)'
                      }
                    />
                    <path
                      d="M0.5 0L6 5.5L11.5 0"
                      fill="none"
                      stroke={themePreset.previewBorder}
                      strokeOpacity={isDarkCanvas ? 0.55 : 0.75}
                      strokeWidth="1"
                    />
                  </svg>
                )}
              {/* Web Link Card Controls (Thumbnail vs Icon mode + Refresh + Open) */}
              {selectedItem.kind === 'browser' && (
                <div className={`flex items-center gap-1 border-r pr-1.5 ${themePreset.borderClass}`}>
                  <Tooltip
                    content={selectedItem.compact ? 'Switch to thumbnail card' : 'Switch to compact icon'}
                    side={selectionToolbarAnchor.tooltipSide}
                    tone={canvasTooltipTone}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const nextCompact = !selectedItem.compact;
                        updateItem(
                          selectedItem.id,
                          {
                            compact: nextCompact,
                            width: nextCompact ? Math.min(selectedItem.width, 320) : Math.max(selectedItem.width, 320),
                            height: nextCompact ? 84 : 248,
                          },
                          { recordUndo: true }
                        );
                      }}
                      className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                    >
                      {selectedItem.compact ? (
                        <>
                          <LayoutGrid className="size-3.5" />
                          <span>Thumb</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="size-3.5" />
                          <span>Icon</span>
                        </>
                      )}
                    </button>
                  </Tooltip>
                  {(() => {
                    const safeSelectedUrl = sanitizeHttpUrl(selectedItem.url);
                    if (!safeSelectedUrl) return null;
                    return (
                      <>
                        {media?.resolveLinkPreview && <Tooltip content="Refresh link preview" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                          <button
                            type="button"
                            onClick={() => void fetchAndApplyLinkPreview(selectedItem.id, safeSelectedUrl, false)}
                            className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                          >
                            <RefreshCw
                              className={`size-3.5 ${
                                loadingPreviewIds.has(selectedItem.id) ? 'animate-spin text-indigo-500' : ''
                              }`}
                            />
                          </button>
                        </Tooltip>}
                        <Tooltip content="Open link in new tab" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                          <a
                            href={safeSelectedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                          >
                            <ExternalLink className="size-3.5" />
                          </a>
                        </Tooltip>
                      </>
                    );
                  })()}
                </div>
              )}

              {/* Sticky Color Swatches */}
              {selectedItem.kind === 'sticky' && (
                <div className={`flex items-center gap-1 border-r pr-1.5 ${themePreset.borderClass}`}>
                  {STICKY_NOTE_COLORS.map((swatch) => (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={() =>
                        updateItem(
                          selectedItem.id,
                          { color: swatch.bg },
                          { recordUndo: true }
                        )
                      }
                      aria-label={`Color ${swatch.label}`}
                      className={`size-5 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                        selectedItem.color === swatch.bg
                          ? `ring-2 ring-indigo-500 ring-offset-1 ${themePreset.ringOffsetClass}`
                          : ''
                      }`}
                      style={{ backgroundColor: swatch.bg, borderColor: swatch.border }}
                    />
                  ))}
                </div>
              )}

              {/* Text Formatting Controls */}
              {selectedItem.kind === 'text' && (
                <>
                  <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                    {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() =>
                          updateItem(
                            selectedItem.id,
                            { fontSize: sz },
                            { recordUndo: true }
                          )
                        }
                        className={`cursor-pointer rounded-md px-1.5 py-1 text-[11px] font-semibold uppercase transition-colors ${
                          (selectedItem.fontSize || 'md') === sz
                            ? themePreset.activeClass
                            : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateItem(
                        selectedItem.id,
                        {
                          fontWeight: selectedItem.fontWeight === 'bold' ? 'normal' : 'bold',
                        },
                        { recordUndo: true }
                      )
                    }
                    aria-label="Toggle bold"
                    className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                      selectedItem.fontWeight === 'bold'
                        ? themePreset.activeClass
                        : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                    }`}
                  >
                    <Bold className="size-3.5" />
                  </button>

                  <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                    {(
                      [
                        { id: 'left', icon: AlignLeft },
                        { id: 'center', icon: AlignCenter },
                        { id: 'right', icon: AlignRight },
                      ] as const
                    ).map(({ id, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          updateItem(
                            selectedItem.id,
                            { textAlign: id },
                            { recordUndo: true }
                          )
                        }
                        aria-label={`Align ${id}`}
                        className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                          (selectedItem.textAlign || 'left') === id
                            ? themePreset.activeClass
                            : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                        }`}
                      >
                        <Icon className="size-3.5" />
                      </button>
                    ))}
                  </div>

                  <div className={`flex items-center gap-1 border-r pr-1.5 ${themePreset.borderClass}`}>
                    {TEXT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          updateItem(
                            selectedItem.id,
                            { color: hex },
                            { recordUndo: true }
                          )
                        }
                        aria-label={`Text color ${hex}`}
                        className={`size-4 cursor-pointer rounded-full border border-slate-400/50 transition-transform hover:scale-110 ${
                          selectedItem.color === hex
                            ? `ring-2 ring-indigo-500 ring-offset-1 ${themePreset.ringOffsetClass}`
                            : ''
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </>
              )}

              {/* Shape Formatting Controls */}
              {selectedItem.kind === 'shape' && (
                <>
                  <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                    {SHAPE_OPTIONS.map((opt) => (
                      <Tooltip key={opt.type} content={opt.label} side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(
                              selectedItem.id,
                              { shapeType: opt.type },
                              { recordUndo: true }
                            )
                          }
                          aria-label={opt.label}
                          className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                            (selectedItem.shapeType || 'rounded') === opt.type
                              ? themePreset.activeClass
                              : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                          }`}
                        >
                          {renderShapeGlyphSvg(opt.type, 'size-4')}
                        </button>
                      </Tooltip>
                    ))}
                  </div>

                  <div className={`flex items-center gap-1 border-r pr-1.5 ${themePreset.borderClass}`}>
                    {SHAPE_FILL_SWATCHES.map((sw) => (
                      <Tooltip key={sw.id} content={`Fill: ${sw.label}`} side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(
                              selectedItem.id,
                              { fillColor: sw.value },
                              { recordUndo: true }
                            )
                          }
                          aria-label={`Fill ${sw.label}`}
                          className={`relative size-4.5 cursor-pointer rounded-full border border-slate-400/50 transition-transform hover:scale-110 ${
                            (selectedItem.fillColor || '#e0e7ff') === sw.value
                              ? `ring-2 ring-indigo-500 ring-offset-1 ${themePreset.ringOffsetClass}`
                              : ''
                          }`}
                          style={{
                            backgroundColor: sw.value === 'transparent' ? 'transparent' : sw.value,
                            backgroundImage:
                              sw.value === 'transparent'
                                ? 'linear-gradient(135deg, transparent 43%, #ef4444 43%, #ef4444 57%, transparent 57%)'
                                : undefined,
                          }}
                        />
                      </Tooltip>
                    ))}
                  </div>

                  <div className={`flex items-center gap-1 border-r pr-1.5 ${themePreset.borderClass}`}>
                    {SHAPE_STROKE_SWATCHES.map((hex) => (
                      <Tooltip key={hex} content="Border color" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(
                              selectedItem.id,
                              { strokeColor: hex },
                              { recordUndo: true }
                            )
                          }
                          aria-label={`Border ${hex}`}
                          className={`size-4 cursor-pointer rounded-full border-2 bg-transparent transition-transform hover:scale-110 ${
                            (selectedItem.strokeColor || '#4f46e5') === hex
                              ? `ring-2 ring-indigo-500 ring-offset-1 ${themePreset.ringOffsetClass}`
                              : ''
                          }`}
                          style={{ borderColor: hex }}
                        />
                      </Tooltip>
                    ))}
                  </div>
                </>
              )}

              {/* Freehand Drawing Formatting Controls */}
              {selectedItem.kind === 'drawing' && (
                <>
                  <div className={`flex items-center gap-1 border-r pr-1.5 ${themePreset.borderClass}`}>
                    {PENCIL_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          updateItem(
                            selectedItem.id,
                            { strokeColor: hex },
                            { recordUndo: true }
                          )
                        }
                        aria-label={`Stroke color ${hex}`}
                        className={`size-4 cursor-pointer rounded-full border border-slate-400/50 transition-transform hover:scale-110 ${
                          selectedItem.strokeColor === hex
                            ? `ring-2 ring-indigo-500 ring-offset-1 ${themePreset.ringOffsetClass}`
                            : ''
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>

                  <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                    {PENCIL_STROKE_WIDTHS.map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() =>
                          updateItem(
                            selectedItem.id,
                            { strokeWidth: w },
                            { recordUndo: true }
                          )
                        }
                        aria-label={`Stroke width ${w}px`}
                        className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                          (selectedItem.strokeWidth ?? 5) === w
                            ? themePreset.activeClass
                            : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                        }`}
                      >
                        <span
                          className="rounded-full bg-current"
                          style={{ width: Math.min(14, w + 2), height: Math.min(14, w + 2) }}
                        />
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Arrow Connector Controls (Straight/Curved, Line Style, Arrowheads, Color, Width, Label) */}
              {selectedItem.kind === 'arrow' && selectedItem.arrowData && (() => {
                const arrowData = selectedItem.arrowData;
                const updateArrow = (patch: Partial<WhiteboardArrowData>) => {
                  const nextData: WhiteboardArrowData = { ...arrowData, ...patch };
                  const geom = computeArrowGeometry(nextData, itemsRef.current);
                  updateItem(
                    selectedItem.id,
                    {
                      x: geom.bounds.x,
                      y: geom.bounds.y,
                      width: geom.bounds.width,
                      height: geom.bounds.height,
                      arrowData: nextData,
                    },
                    { recordUndo: true }
                  );
                };

                return (
                  <>
                    {/* Straight vs Curved */}
                    <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                      <Tooltip content="Straight arrow" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                        <button
                          type="button"
                          onClick={() => updateArrow({ curveType: 'straight', curveOffset: 0 })}
                          aria-label="Straight arrow"
                          className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                            arrowData.curveType !== 'curved'
                              ? themePreset.activeClass
                              : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                          }`}
                        >
                          <Minus className="size-3.5 -rotate-45" />
                        </button>
                      </Tooltip>
                      <Tooltip content="Curved arrow" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                        <button
                          type="button"
                          onClick={() =>
                            updateArrow({
                              curveType: 'curved',
                              curveOffset:
                                Math.abs(arrowData.curveOffset || 0) >= 8 ? arrowData.curveOffset : 56,
                            })
                          }
                          aria-label="Curved arrow"
                          className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                            arrowData.curveType === 'curved'
                              ? themePreset.activeClass
                              : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                          }`}
                        >
                          <Spline className="size-3.5" />
                        </button>
                      </Tooltip>
                    </div>

                    {/* Stroke Style: Solid / Dashed / Dotted */}
                    <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                      {(
                        [
                          { id: 'solid', label: 'Solid line', dash: undefined },
                          { id: 'dashed', label: 'Dashed line', dash: '4 3' },
                          { id: 'dotted', label: 'Dotted line', dash: '1.2 3' },
                        ] as const
                      ).map((st) => (
                        <Tooltip key={st.id} content={st.label} side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                          <button
                            type="button"
                            onClick={() => updateArrow({ strokeStyle: st.id })}
                            aria-label={st.label}
                            className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                              (arrowData.strokeStyle || 'solid') === st.id
                                ? themePreset.activeClass
                                : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                            }`}
                          >
                            <svg width="16" height="6" viewBox="0 0 16 6" fill="none">
                              <line
                                x1="1"
                                y1="3"
                                x2="15"
                                y2="3"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeDasharray={st.dash}
                              />
                            </svg>
                          </button>
                        </Tooltip>
                      ))}
                    </div>

                    {/* Arrowheads: End / Both / None */}
                    <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                      {(
                        [
                          { id: 'end', label: 'Single arrow' },
                          { id: 'both', label: 'Double arrow' },
                          { id: 'none', label: 'Connector line' },
                        ] as const
                      ).map((hd) => (
                        <Tooltip key={hd.id} content={hd.label} side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                          <button
                            type="button"
                            onClick={() => updateArrow({ headStyle: hd.id })}
                            aria-label={hd.label}
                            className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                              (arrowData.headStyle || 'end') === hd.id
                                ? themePreset.activeClass
                                : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                            }`}
                          >
                            <svg width="16" height="10" viewBox="0 0 16 10" fill="none">
                              <line x1="2" y1="5" x2="14" y2="5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                              {(hd.id === 'end' || hd.id === 'both') && (
                                <path d="M10.5 2L14 5L10.5 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                              )}
                              {hd.id === 'both' && (
                                <path d="M5.5 2L2 5L5.5 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                              )}
                            </svg>
                          </button>
                        </Tooltip>
                      ))}
                    </div>

                    {/* Stroke Color */}
                    <div className={`flex items-center gap-1 border-r pr-1.5 ${themePreset.borderClass}`}>
                      {SHAPE_STROKE_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            updateItem(
                              selectedItem.id,
                              { strokeColor: hex },
                              { recordUndo: true }
                            )
                          }
                          aria-label={`Arrow color ${hex}`}
                          className={`size-4 cursor-pointer rounded-full border border-slate-400/50 transition-transform hover:scale-110 ${
                            (selectedItem.strokeColor || '#4f46e5') === hex
                              ? `ring-2 ring-indigo-500 ring-offset-1 ${themePreset.ringOffsetClass}`
                              : ''
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>

                    {/* Stroke Thickness + Label */}
                    <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                      {([2, 3, 5] as const).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() =>
                            updateItem(
                              selectedItem.id,
                              { strokeWidth: w },
                              { recordUndo: true }
                            )
                          }
                          aria-label={`Arrow thickness ${w}px`}
                          className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                            (selectedItem.strokeWidth ?? 3) === w
                              ? themePreset.activeClass
                              : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                          }`}
                        >
                          <span
                            className="rounded-full bg-current"
                            style={{ width: w + 3, height: w + 3 }}
                          />
                        </button>
                      ))}
                      <Tooltip content="Add or edit label" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                        <button
                          type="button"
                          onClick={() => setEditingTextId(selectedItem.id)}
                          aria-label="Edit arrow label"
                          className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                            editingTextId === selectedItem.id
                              ? themePreset.activeClass
                              : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                          }`}
                        >
                          <Type className="size-3.5" />
                        </button>
                      </Tooltip>
                    </div>
                  </>
                );
              })()}

              {/* GIF Playback Controls */}
              {selectedItem.kind === 'gif' && (
                <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                  <Tooltip
                    content={selectedItem.paused ? 'Play GIF' : 'Pause GIF'}
                    side={selectionToolbarAnchor.tooltipSide}
                    tone={canvasTooltipTone}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateItem(
                          selectedItem.id,
                          { paused: !selectedItem.paused },
                          { recordUndo: true }
                        )
                      }
                      aria-label={selectedItem.paused ? 'Play GIF' : 'Pause GIF'}
                      className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        selectedItem.paused
                          ? themePreset.activeClass
                          : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                      }`}
                    >
                      {selectedItem.paused ? (
                        <>
                          <Play className="size-3.5 fill-current" />
                          <span>Play</span>
                        </>
                      ) : (
                        <>
                          <Pause className="size-3.5" />
                          <span>Pause</span>
                        </>
                      )}
                    </button>
                  </Tooltip>
                </div>
              )}

              {/* Icon Color Swatches for Built-in Lucide & Monochrome Vector Icons */}
              {selectedItem.kind === 'sticker' &&
                selectedItem.stickerIcon &&
                (getBuiltInIconById(selectedItem.stickerIcon) ||
                  !isMulticolorIconifyId(selectedItem.stickerIcon)) && (
                  <div className={`flex items-center gap-1 border-r pr-2 ${themePreset.borderClass}`}>
                    {ICON_COLOR_SWATCHES.map((swatch) => {
                      const active = (selectedItem.color || '') === swatch.value;
                      const previewBg =
                        swatch.value || (isDarkCanvas ? '#f1f5f9' : '#1e293b');
                      return (
                        <Tooltip
                          key={swatch.id}
                          content={`Color: ${swatch.label}`}
                          side={selectionToolbarAnchor.tooltipSide}
                          tone={canvasTooltipTone}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(
                                selectedItem.id,
                                { color: swatch.value || undefined },
                                { recordUndo: true }
                              )
                            }
                            aria-label={`Set icon color ${swatch.label}`}
                            style={{ backgroundColor: previewBg }}
                            className={`size-4.5 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                              active
                                ? `ring-2 ring-indigo-500 ring-offset-1 ${themePreset.ringOffsetClass}`
                                : 'border-black/15 dark:border-white/20'
                            }`}
                          />
                        </Tooltip>
                      );
                    })}
                  </div>
                )}

              {/* Rotate Controls for Stickers, Sticky Notes, Shapes & Drawings (locked toolbar anchor prevents jumping) */}
              {isRotatableKind(selectedItem.kind) && (() => {
                const currentRot = Math.round(selectedItem.rotation || 0);
                const applyToolbarRotation = (nextDeg: number) => {
                  if (selectionToolbarAnchor) {
                    lockedToolbarAnchorRef.current = {
                      itemId: selectedItem.id,
                      viewportKey: `${viewport.x}|${viewport.y}|${viewport.zoom}|${canvasSize.width}|${canvasSize.height}`,
                      boxKey: `${selectedItem.x}|${selectedItem.y}|${selectedItem.width}|${selectedItem.height}`,
                      anchor: selectionToolbarAnchor,
                    };
                  }
                  updateItem(
                    selectedItem.id,
                    { rotation: normalizeRotationDeg(nextDeg) },
                    { recordUndo: true }
                  );
                };
                return (
                  <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                    <Tooltip content="Rotate left 15°" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                      <button
                        type="button"
                        aria-label="Rotate left 15 degrees"
                        onClick={() => applyToolbarRotation(currentRot - 15)}
                        className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                      >
                        <RotateCcw className="size-3.5" />
                      </button>
                    </Tooltip>
                    <Tooltip
                      content={currentRot === 0 ? 'Rotation: 0°' : 'Click to reset rotation to 0°'}
                      side={selectionToolbarAnchor.tooltipSide}
                      tone={canvasTooltipTone}
                    >
                      <button
                        type="button"
                        disabled={currentRot === 0}
                        onClick={() => applyToolbarRotation(0)}
                        aria-label={`Reset rotation from ${currentRot} degrees to 0`}
                        className={`h-7 min-w-9 rounded-lg px-1.5 font-mono text-[11px] font-semibold transition-colors ${
                          currentRot === 0
                            ? `${themePreset.mutedTextClass} cursor-default opacity-60`
                            : `cursor-pointer ${themePreset.activeClass}`
                        }`}
                      >
                        {currentRot}°
                      </button>
                    </Tooltip>
                    <Tooltip content="Rotate right 15°" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                      <button
                        type="button"
                        aria-label="Rotate right 15 degrees"
                        onClick={() => applyToolbarRotation(currentRot + 15)}
                        className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                      >
                        <RotateCw className="size-3.5" />
                      </button>
                    </Tooltip>
                  </div>
                );
              })()}

              {/* Layer Order: Bring to Front / Send to Back */}
              <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                <Tooltip
                  content={isSelectedAtFront ? 'Already at front' : 'Bring to front (Ctrl+])'}
                  side={selectionToolbarAnchor.tooltipSide}
                  tone={canvasTooltipTone}
                >
                  <button
                    type="button"
                    disabled={isSelectedAtFront}
                    onClick={() => handleBringToFront(selectedItem.id)}
                    aria-label="Bring to front"
                    className={`grid size-7 place-items-center rounded-lg transition-colors ${
                      isSelectedAtFront
                        ? `${themePreset.mutedTextClass} cursor-not-allowed opacity-35`
                        : `${themePreset.mutedTextClass} ${themePreset.hoverClass} cursor-pointer`
                    }`}
                  >
                    <ArrowUpToLine className="size-3.5" />
                  </button>
                </Tooltip>
                <Tooltip
                  content={isSelectedAtBack ? 'Already at back' : 'Send to back (Ctrl+[)'}
                  side={selectionToolbarAnchor.tooltipSide}
                  tone={canvasTooltipTone}
                >
                  <button
                    type="button"
                    disabled={isSelectedAtBack}
                    onClick={() => handleSendToBack(selectedItem.id)}
                    aria-label="Send to back"
                    className={`grid size-7 place-items-center rounded-lg transition-colors ${
                      isSelectedAtBack
                        ? `${themePreset.mutedTextClass} cursor-not-allowed opacity-35`
                        : `${themePreset.mutedTextClass} ${themePreset.hoverClass} cursor-pointer`
                    }`}
                  >
                    <ArrowDownToLine className="size-3.5" />
                  </button>
                </Tooltip>
              </div>

              <Tooltip content="Duplicate (Ctrl+D)" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => duplicateItem(selectedItem.id)}
                  className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <Copy className="size-3.5" />
                </button>
              </Tooltip>

              <Tooltip content="Delete (Del)" side={selectionToolbarAnchor.tooltipSide} tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => deleteItem(selectedItem.id)}
                  className="grid size-7 cursor-pointer place-items-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/15"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </Tooltip>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <div
          ref={zoomRegionRef}
          onPointerDown={(e) => e.stopPropagation()}
          className="mw-whiteboard-zoom absolute bottom-5 left-4 z-[50]"
        >
          {compactControls && (
            <Tooltip content="Zoom" side="top" tone={canvasTooltipTone}>
              <button
                ref={zoomTriggerRef}
                type="button"
                aria-label="Zoom options"
                aria-expanded={zoomPopoverOpen}
                aria-controls={zoomPopoverOpen ? zoomGroupId : undefined}
                onClick={() => {
                  setElementsPanelOpen(false);
                  setActivePopover(null);
                  setZoomPopoverOpen((open) => !open);
                }}
                className={`grid size-11 cursor-pointer place-items-center rounded-xl border backdrop-blur-md ${floatingIslandClass} ${zoomPopoverOpen ? themePreset.activeClass : themePreset.hoverClass}`}
              >
                <ZoomIn className="size-4" aria-hidden="true" />
              </button>
            </Tooltip>
          )}
          {(!compactControls || zoomPopoverOpen) && (
            <div
              id={zoomGroupId}
              role="group"
              aria-label="Zoom"
              className={`flex w-max items-center gap-0.5 rounded-xl border p-1 backdrop-blur-md ${floatingIslandClass} ${compactControls ? 'absolute bottom-full left-0 mb-2 [&_button]:min-h-11 [&_button]:min-w-11' : ''}`}
            >
              <Tooltip content="Zoom out" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => zoomBy(0.85)}
                  aria-label="Zoom out"
                  className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <Minus className="size-3.5" />
                </button>
              </Tooltip>
              <button
                type="button"
                onClick={() => setViewport((vp) => ({ ...vp, zoom: 1 }))}
                aria-label={`Reset zoom, current zoom ${Math.round(viewport.zoom * 100)}%`}
                className={`min-w-[3.1rem] cursor-pointer rounded-lg px-1.5 py-1 text-center text-[11px] font-semibold tabular-nums transition-colors ${themePreset.hoverClass}`}
              >
                {Math.round(viewport.zoom * 100)}%
              </button>
              <Tooltip content="Zoom in" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => zoomBy(1.18)}
                  aria-label="Zoom in"
                  className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <Plus className="size-3.5" />
                </button>
              </Tooltip>
              <div className={`mx-0.5 h-4 w-px ${themePreset.dividerClass}`} />
              <Tooltip content="Fit board to screen" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => fitToView()}
                  aria-label="Fit board to screen"
                  className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <Maximize2 className="size-3.5" />
                </button>
              </Tooltip>
            </div>
          )}
        </div>

        {/* Bottom-Right Elements / Layers Panel & Toggle */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="mw-whiteboard-elements-toggle absolute bottom-5 right-4 z-[50]"
        >
          <Tooltip content="Elements & layers (L)" side="top" tone={canvasTooltipTone}>
            <button
              type="button"
              ref={elementsTriggerRef}
              onClick={toggleElementsPanel}
              aria-label="Toggle elements panel"
              aria-expanded={elementsPanelOpen}
              aria-controls={elementsPanelOpen ? elementsPanelId : undefined}
              className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border text-xs font-semibold backdrop-blur-md transition-colors ${
                compactControls ? 'size-11' : 'h-9 px-3'
              } ${
                elementsPanelOpen
                  ? `${floatingIslandClass} ring-1 ring-indigo-500/45`
                  : `${floatingIslandClass} ${themePreset.hoverClass}`
              }`}
            >
              <Layers className="size-3.5" aria-hidden="true" />
              {!compactControls && (
                <>
                  <span>Elements</span>
                  <span className={`text-[11px] font-medium tabular-nums ${themePreset.mutedTextClass}`}>
                    · {activePageItems.length}
                  </span>
                </>
              )}
            </button>
          </Tooltip>
        </div>

        <WhiteboardElementsPanel
          id={elementsPanelId}
          open={elementsPanelOpen}
          compact={compactControls}
          items={activePageItems}
          selectedId={selectedId}
          selectedIds={selectedIds}
          canEdit={canEdit}
          themePreset={themePreset}
          onClose={() => {
            setElementsPanelOpen(false);
            if (compactControls) elementsTriggerRef.current?.focus();
          }}
          onSelect={(itemId) => {
            setSelectedId(itemId);
            setTool('select');
          }}
          onFocusItem={(item) => {
            setTool('select');
            focusItemInViewport(item);
          }}
          onMoveStep={handleMoveLayerStep}
          onReorderLayers={handleReorderLayers}
          onBringToFront={handleBringToFront}
          onSendToBack={handleSendToBack}
          onDuplicate={duplicateItem}
          onDelete={deleteItem}
        />

        {/* Floating Pencil Brush Controls Bar (when Pencil tool is active) */}
        <AnimatePresence>
          {tool === 'pencil' && canEdit && !activePopover && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute bottom-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-2xl border px-3 py-1.5 backdrop-blur-xl ${floatingIslandClass}`}
            >
              <span className={`text-[11px] font-semibold whitespace-nowrap ${themePreset.mutedTextClass}`}>
                Smooth Pen
              </span>
              <div className={`h-4 w-px ${themePreset.dividerClass}`} />
              <div className="flex items-center gap-1.5">
                {PENCIL_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setPencilColor(hex)}
                    aria-label={`Pen color ${hex}`}
                    className={`size-4.5 cursor-pointer rounded-full border border-slate-400/50 transition-transform hover:scale-110 ${
                      pencilColor === hex
                        ? `ring-2 ring-indigo-500 ring-offset-1 ${themePreset.ringOffsetClass}`
                        : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className={`h-4 w-px ${themePreset.dividerClass}`} />
              <div className="flex items-center gap-0.5">
                {PENCIL_STROKE_WIDTHS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setPencilWidth(w)}
                    aria-label={`Brush size ${w}px`}
                    className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                      pencilWidth === w
                        ? themePreset.activeClass
                        : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                    }`}
                  >
                    <span
                      className="rounded-full bg-current"
                      style={{ width: Math.min(14, w + 2), height: Math.min(14, w + 2) }}
                    />
                  </button>
                ))}
              </div>
              <div className={`h-4 w-px ${themePreset.dividerClass}`} />
              <button
                type="button"
                onClick={() => setTool('select')}
                className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
              >
                Done
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Arrow Mode Bar (when Arrow tool is active) */}
        <AnimatePresence>
          {tool === 'arrow' && canEdit && !activePopover && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute bottom-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-2xl border px-3 py-1.5 backdrop-blur-xl ${floatingIslandClass}`}
            >
              <ArrowUpRight className="size-3.5 text-indigo-500" />
              <span className={`text-[11px] font-medium whitespace-nowrap ${themePreset.mutedTextClass}`}>
                Drag to draw or connect elements · Hold Alt for free draw
              </span>
              <div className={`h-4 w-px ${themePreset.dividerClass}`} />
              <button
                type="button"
                onClick={() => setTool('select')}
                className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
              >
                Done
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tool Popovers above the Bottom Dock */}
        <AnimatePresence>
          {activePopover && canEdit && (
            <motion.div
              key={activePopover}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.15 }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`mw-whiteboard-tool-popover absolute bottom-20 left-1/2 z-[50] ${
                activePopover === 'stickers' ? 'w-[430px]' : 'w-[390px]'
              } -translate-x-1/2 rounded-2xl border p-4 backdrop-blur-xl ${popoverClass}`}
            >
              {/* IMAGE POPOVER */}
              {activePopover === 'image' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold">Add Image</h3>
                    <button
                      type="button"
                      onClick={() => setActivePopover(null)}
                      className={`cursor-pointer rounded-md p-1 transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void handleUploadImageFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3 text-xs font-semibold transition-colors hover:border-indigo-500 disabled:opacity-50 ${themePreset.subSurfaceClass} ${themePreset.hoverClass}`}
                  >
                    {uploadingImage ? (
                      <Loader2 className="size-4 animate-spin text-indigo-500" />
                    ) : (
                      <Upload className="size-4 text-indigo-500" />
                    )}
                    <span>
                      {uploadingImage ? 'Compressing image…' : 'Upload PNG, JPG, WebP, or GIF'}
                    </span>
                  </button>

                  <div className={`flex items-center gap-2 text-[11px] ${themePreset.mutedTextClass}`}>
                    <span className={`h-px flex-1 ${themePreset.dividerClass}`} />
                    <span>or paste URL</span>
                    <span className={`h-px flex-1 ${themePreset.dividerClass}`} />
                  </div>

                  <form onSubmit={handleCreateImageFromUrl} className="flex gap-2">
                    <input
                      type="text"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      placeholder="https://example.com/photo.jpg"
                      className={`min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none select-text ${themePreset.inputClass}`}
                    />
                    <button
                      type="submit"
                      className="cursor-pointer rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 whitespace-nowrap"
                    >
                      Add
                    </button>
                  </form>

                  {imageError && (
                    <p className="text-xs text-rose-500">{imageError}</p>
                  )}
                </div>
              )}

              {/* WEB LINK CARD POPOVER */}
              {activePopover === 'browser' && (
                <form onSubmit={handleCreateBrowserCard} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold">Add Web Link Card</h3>
                    <button
                      type="button"
                      onClick={() => setActivePopover(null)}
                      className={`cursor-pointer rounded-md p-1 transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${themePreset.mutedTextClass}`}>
                    Pins any link with its page thumbnail, site icon, and title — click to open anytime.
                  </p>
                  <div className={`grid grid-cols-2 gap-1.5 rounded-xl border p-1 ${themePreset.subSurfaceClass}`}>
                    <button
                      type="button"
                      onClick={() => setBrowserCompactMode(false)}
                      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        !browserCompactMode
                          ? themePreset.activeSurfaceClass
                          : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                      }`}
                    >
                      <LayoutGrid className="size-3.5" />
                      <span>Thumbnail</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrowserCompactMode(true)}
                      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        browserCompactMode
                          ? themePreset.activeSurfaceClass
                          : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                      }`}
                    >
                      <Link2 className="size-3.5" />
                      <span>Icon Only</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    autoFocus
                    value={browserUrlInput}
                    onChange={(e) => setBrowserUrlInput(e.target.value)}
                    placeholder="https://example.com/article"
                    className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none select-text ${themePreset.inputClass}`}
                  />
                  <input
                    type="text"
                    maxLength={120}
                    value={browserTitleInput}
                    onChange={(e) => setBrowserTitleInput(e.target.value)}
                    placeholder="Optional custom title"
                    className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none select-text ${themePreset.inputClass}`}
                  />
                  {browserError && (
                    <p className="text-xs text-rose-500">{browserError}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500"
                    >
                      Add Link Card
                    </button>
                  </div>
                </form>
              )}

              {/* YOUTUBE POPOVER */}
              {activePopover === 'youtube' && (
                <form onSubmit={handleCreateYouTubeCard} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold">Add YouTube Player</h3>
                    <button
                      type="button"
                      onClick={() => setActivePopover(null)}
                      className={`cursor-pointer rounded-md p-1 transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    autoFocus
                    value={youtubeUrlInput}
                    onChange={(e) => setYoutubeUrlInput(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none select-text ${themePreset.inputClass}`}
                  />
                  <input
                    type="text"
                    maxLength={120}
                    value={youtubeTitleInput}
                    onChange={(e) => setYoutubeTitleInput(e.target.value)}
                    placeholder="Optional video title"
                    className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none select-text ${themePreset.inputClass}`}
                  />
                  {youtubeError && (
                    <p className="text-xs text-rose-500">{youtubeError}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="cursor-pointer rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-500"
                    >
                      Embed Video Player
                    </button>
                  </div>
                </form>
              )}

              {/* STICKERS, ONLINE VECTOR SVGs & GIFS PICKER */}
              {activePopover === 'stickers' && (
                <WhiteboardMediaPicker
                  themePreset={themePreset}
                  services={media}
                  onClose={() => setActivePopover(null)}
                  onSelectLocalSticker={handleAddSticker}
                  onSelectOnlineSticker={handleAddOnlineSticker}
                  onSelectGif={handleAddGif}
                />
              )}

              {/* SHAPES PICKER POPOVER */}
              {activePopover === 'shapes' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold">Add Shape</h3>
                    <button
                      type="button"
                      onClick={() => setActivePopover(null)}
                      className={`cursor-pointer rounded-md p-1 transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <p className={`text-[11px] ${themePreset.mutedTextClass}`}>
                    Pick a shape to insert. Double-click any shape on the board to add a label.
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {SHAPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.type}
                        type="button"
                        onClick={() => handleAddShape(opt.type)}
                        className={`group flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-3 transition-colors hover:border-indigo-500/60 ${themePreset.subSurfaceClass} ${themePreset.hoverClass}`}
                      >
                        <span className="text-indigo-500 transition-transform duration-150 group-hover:scale-110">
                          {renderShapeGlyphSvg(opt.type, 'size-7')}
                        </span>
                        <span className={`text-[11px] font-medium ${themePreset.mutedTextClass}`}>
                          {opt.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* CLASSROOM & GROUP DYNAMICS WIDGETS POPOVER */}
              {activePopover === 'widgets' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold">Interactive Widgets</h3>
                    <button
                      type="button"
                      onClick={() => setActivePopover(null)}
                      className={`cursor-pointer rounded-md p-1 transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <p className={`text-[11px] ${themePreset.mutedTextClass}`}>
                    Live collaborative tools for classes, workshops, and team dynamics.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {WIDGET_CATALOG.map((w) => (
                      <button
                        key={w.type}
                        type="button"
                        onClick={() => handleAddWidget(w.type)}
                        className={`group flex cursor-pointer flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors hover:border-indigo-500/60 ${themePreset.subSurfaceClass} ${themePreset.hoverClass}`}
                      >
                        <span
                          className={`grid size-8 place-items-center rounded-lg ${
                            w.type === 'timer'
                              ? 'bg-indigo-500/15 text-indigo-500'
                              : w.type === 'poll'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : w.type === 'spinner'
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-sky-500/15 text-sky-500'
                          }`}
                        >
                          {w.type === 'timer' && <Timer className="size-4" />}
                          {w.type === 'poll' && <BarChart3 className="size-4" />}
                          {w.type === 'spinner' && <Dices className="size-4" />}
                          {w.type === 'checklist' && <CheckSquare className="size-4" />}
                        </span>
                        <span className="font-display text-xs font-semibold">
                          {w.label}
                        </span>
                        <span className={`text-[10px] leading-snug ${themePreset.mutedTextClass}`}>
                          {w.description}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Bottom Studio Creation Dock */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`mw-whiteboard-tools absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-2xl border p-1.5 backdrop-blur-xl ${floatingIslandClass} ${compactControls ? 'mw-whiteboard-tools-compact' : ''}`}
        >
          <Tooltip content="Select & move (V)" side="top" tone={canvasTooltipTone}>
            <button
              type="button"
              onClick={() => {
                setTool('select');
                setActivePopover(null);
              }}
              aria-label="Select tool"
              className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                tool === 'select' && !activePopover
                  ? themePreset.activeClass
                  : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
              }`}
            >
              <MousePointer2 className="size-4" />
            </button>
          </Tooltip>

          <Tooltip content="Pan canvas (H or Space)" side="top" tone={canvasTooltipTone}>
            <button
              type="button"
              onClick={() => {
                setTool('hand');
                setActivePopover(null);
              }}
              aria-label="Hand pan tool"
              className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                tool === 'hand' || spacePressed
                  ? themePreset.activeClass
                  : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
              }`}
            >
              <Hand className="size-4" />
            </button>
          </Tooltip>

          {canEdit && (
            <>
              <Tooltip content="Smooth pencil (P)" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool((prev) => (prev === 'pencil' ? 'select' : 'pencil'));
                    setActivePopover(null);
                  }}
                  aria-label="Smooth pencil tool"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                    tool === 'pencil'
                      ? themePreset.activeClass
                      : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                  }`}
                >
                  <Pencil className="size-4" />
                </button>
              </Tooltip>

              <div className={`mx-1 h-5 w-px ${themePreset.dividerClass}`} />

              <Tooltip content="Add text (T)" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool('select');
                    handleAddText();
                  }}
                  aria-label="Add text"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <Type className="size-4" />
                </button>
              </Tooltip>

              <Tooltip content="Add sticky note (S)" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool('select');
                    handleAddSticky();
                  }}
                  aria-label="Add sticky note"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <StickyNote className="size-4" />
                </button>
              </Tooltip>

              <Tooltip content="Add shapes" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool('select');
                    setActivePopover((p) => (p === 'shapes' ? null : 'shapes'));
                  }}
                  aria-label="Add shapes"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                    activePopover === 'shapes'
                      ? themePreset.activeClass
                      : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                  }`}
                >
                  <Shapes className="size-4" />
                </button>
              </Tooltip>

              <Tooltip content="Arrow & connector (A)" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool((prev) => (prev === 'arrow' ? 'select' : 'arrow'));
                    setActivePopover(null);
                  }}
                  aria-label="Arrow and connector tool"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                    tool === 'arrow'
                      ? themePreset.activeClass
                      : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                  }`}
                >
                  <ArrowUpRight className="size-4" />
                </button>
              </Tooltip>

              <Tooltip content="Classroom & group widgets" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool('select');
                    setActivePopover((p) => (p === 'widgets' ? null : 'widgets'));
                  }}
                  aria-label="Add interactive widget"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                    activePopover === 'widgets'
                      ? themePreset.activeClass
                      : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                  }`}
                >
                  <Sparkles className="size-4" />
                </button>
              </Tooltip>

              <div className={`mx-1 h-5 w-px ${themePreset.dividerClass}`} />

              <Tooltip content="Add image (upload or URL)" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool('select');
                    setImageError(null);
                    setActivePopover((p) => (p === 'image' ? null : 'image'));
                  }}
                  aria-label="Add image"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                    activePopover === 'image'
                      ? themePreset.activeClass
                      : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                  }`}
                >
                  <ImageIcon className="size-4" />
                </button>
              </Tooltip>

              <Tooltip content="Add web link card" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool('select');
                    setBrowserError(null);
                    setActivePopover((p) => (p === 'browser' ? null : 'browser'));
                  }}
                  aria-label="Add web link card"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                    activePopover === 'browser'
                      ? themePreset.activeClass
                      : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                  }`}
                >
                  <Link2 className="size-4" />
                </button>
              </Tooltip>

              <Tooltip content="Embed YouTube player" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool('select');
                    setYoutubeError(null);
                    setActivePopover((p) => (p === 'youtube' ? null : 'youtube'));
                  }}
                  aria-label="Embed YouTube video"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                    activePopover === 'youtube'
                      ? themePreset.activeClass
                      : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                  }`}
                >
                  <Play className="size-4" />
                </button>
              </Tooltip>

              <Tooltip content="Stickers, Icons & GIFs (K)" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={() => {
                    setTool('select');
                    setActivePopover((p) => (p === 'stickers' ? null : 'stickers'));
                  }}
                  aria-label="Stickers, icons, and GIFs"
                  className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                    activePopover === 'stickers'
                      ? themePreset.activeClass
                      : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                  }`}
                >
                  <Smile className="size-4" />
                </button>
              </Tooltip>
            </>
          )}
        </div>
      </div>

    </div>
  );
}
