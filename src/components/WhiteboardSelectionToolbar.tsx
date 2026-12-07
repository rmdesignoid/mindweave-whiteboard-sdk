import { useLayoutEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  Copy,
  ExternalLink,
  LayoutGrid,
  Link2,
  Minus,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Spline,
  Trash2,
  Type,
} from 'lucide-react';
import type { CanvasThemePreset } from '../lib/canvasThemes.js';
import { isMulticolorIconifyId, sanitizeHttpUrl } from '../lib/safeUrl.js';
import { computeArrowGeometry } from '../lib/whiteboardArrows.js';
import { PENCIL_COLORS, PENCIL_STROKE_WIDTHS } from '../lib/whiteboardDrawing.js';
import {
  isRotatableKind,
  normalizeRotationDeg,
  type MultiSelectToolbarAnchor,
  type SelectionToolbarAnchor,
  type Size2D,
} from '../lib/whiteboardGeometry.js';
import { getBuiltInIconById, ICON_COLOR_SWATCHES } from '../lib/whiteboardIcons.js';
import { STICKY_NOTE_COLORS } from '../lib/whiteboardStickers.js';
import type {
  WhiteboardArrowData,
  WhiteboardItemRecord,
} from '../types/whiteboard.js';
import { Tooltip } from './Tooltip.js';
import {
  renderShapeGlyphSvg,
  SHAPE_FILL_SWATCHES,
  SHAPE_OPTIONS,
  SHAPE_STROKE_SWATCHES,
} from './WhiteboardShapeItem.js';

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

export interface WhiteboardSelectionToolbarProps {
  canEdit: boolean;
  canvasWidth: number;
  isDarkCanvas: boolean;
  themePreset: CanvasThemePreset;
  canvasTooltipTone: 'canvas-dark' | 'canvas-light';
  isDraggingItem: boolean;
  multiSelectedCount: number;
  multiSelectToolbarAnchor: MultiSelectToolbarAnchor | null;
  selectedItem: WhiteboardItemRecord | null;
  selectionToolbarAnchor: SelectionToolbarAnchor | null;
  allItems: Record<string, WhiteboardItemRecord>;
  editingTextId: string | null;
  loadingPreviewIds: ReadonlySet<string>;
  hasLinkPreviewResolver: boolean;
  isSelectedAtFront: boolean;
  isSelectedAtBack: boolean;
  onMeasureToolbarSize: (size: Size2D) => void;
  onUpdateItem: (
    itemId: string,
    patch: Partial<WhiteboardItemRecord>,
    options?: { recordUndo?: boolean }
  ) => void;
  onRotateFromToolbar: (item: WhiteboardItemRecord, nextDeg: number) => void;
  onRefreshLinkPreview: (itemId: string, url: string) => void;
  onEditArrowLabel: (itemId: string) => void;
  onBringToFront: (itemId: string) => void;
  onSendToBack: (itemId: string) => void;
  onDuplicateItem: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onDuplicateSelectedItems: () => void;
  onDeleteSelectedItems: () => void;
}

export function WhiteboardSelectionToolbar({
  canEdit,
  canvasWidth,
  isDarkCanvas,
  themePreset,
  canvasTooltipTone,
  isDraggingItem,
  multiSelectedCount,
  multiSelectToolbarAnchor,
  selectedItem,
  selectionToolbarAnchor,
  allItems,
  editingTextId,
  loadingPreviewIds,
  hasLinkPreviewResolver,
  isSelectedAtFront,
  isSelectedAtBack,
  onMeasureToolbarSize,
  onUpdateItem,
  onRotateFromToolbar,
  onRefreshLinkPreview,
  onEditArrowLabel,
  onBringToFront,
  onSendToBack,
  onDuplicateItem,
  onDeleteItem,
  onDuplicateSelectedItems,
  onDeleteSelectedItems,
}: WhiteboardSelectionToolbarProps) {
  const selectionToolbarRef = useRef<HTMLDivElement | null>(null);
  const floatingIslandClass = themePreset.islandClass;
  const maxToolbarWidth = Math.max(200, canvasWidth - 24);

  useLayoutEffect(() => {
    const el = selectionToolbarRef.current;
    if (!el) return;
    const measure = () => {
      const nextW = Math.round(el.offsetWidth);
      const nextH = Math.round(el.offsetHeight);
      if (nextW > 0 && nextH > 0) {
        onMeasureToolbarSize({ width: nextW, height: nextH });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    selectedItem?.id,
    selectedItem?.kind,
    selectedItem?.compact,
    selectedItem?.url,
    selectedItem?.paused,
    selectedItem?.arrowData?.curveType,
    isDraggingItem,
    canvasWidth,
    onMeasureToolbarSize,
  ]);

  return (
    <>
      {/* Multi-Select Group Action Bar */}
      <AnimatePresence>
        {multiSelectedCount > 1 && multiSelectToolbarAnchor && canEdit && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: multiSelectToolbarAnchor.left,
              top: multiSelectToolbarAnchor.top,
              maxWidth: maxToolbarWidth,
            }}
            className="pointer-events-none absolute z-30 w-max -translate-x-1/2"
          >
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              className={`pointer-events-auto flex w-max max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border px-3 py-1.5 backdrop-blur-xl ${floatingIslandClass}`}
            >
              <span className={`whitespace-nowrap text-xs font-semibold tabular-nums ${themePreset.mutedTextClass}`}>
                {multiSelectedCount} selected
              </span>
              <div className={`h-4 w-px ${themePreset.dividerClass}`} />
              <Tooltip content="Duplicate group (Ctrl+D)" side="top" tone={canvasTooltipTone}>
                <button
                  type="button"
                  onClick={onDuplicateSelectedItems}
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
                  onClick={onDeleteSelectedItems}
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
              maxWidth: maxToolbarWidth,
            }}
            className="pointer-events-none absolute z-30 w-max -translate-x-1/2"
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
              className={`pointer-events-auto relative flex w-max max-w-full flex-wrap items-center justify-center gap-x-1 gap-y-1.5 rounded-2xl border px-2 py-1.5 backdrop-blur-xl ${floatingIslandClass}`}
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

              {/* Web Link Card Controls */}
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
                        onUpdateItem(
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
                        {hasLinkPreviewResolver && (
                          <Tooltip
                            content="Refresh link preview"
                            side={selectionToolbarAnchor.tooltipSide}
                            tone={canvasTooltipTone}
                          >
                            <button
                              type="button"
                              onClick={() => onRefreshLinkPreview(selectedItem.id, safeSelectedUrl)}
                              className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                            >
                              <RefreshCw
                                className={`size-3.5 ${
                                  loadingPreviewIds.has(selectedItem.id) ? 'animate-spin text-indigo-500' : ''
                                }`}
                              />
                            </button>
                          </Tooltip>
                        )}
                        <Tooltip
                          content="Open link in new tab"
                          side={selectionToolbarAnchor.tooltipSide}
                          tone={canvasTooltipTone}
                        >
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
                        onUpdateItem(selectedItem.id, { color: swatch.bg }, { recordUndo: true })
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
                          onUpdateItem(selectedItem.id, { fontSize: sz }, { recordUndo: true })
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
                      onUpdateItem(
                        selectedItem.id,
                        { fontWeight: selectedItem.fontWeight === 'bold' ? 'normal' : 'bold' },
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
                          onUpdateItem(selectedItem.id, { textAlign: id }, { recordUndo: true })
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
                          onUpdateItem(selectedItem.id, { color: hex }, { recordUndo: true })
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
                      <Tooltip
                        key={opt.type}
                        content={opt.label}
                        side={selectionToolbarAnchor.tooltipSide}
                        tone={canvasTooltipTone}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateItem(selectedItem.id, { shapeType: opt.type }, { recordUndo: true })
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
                      <Tooltip
                        key={sw.id}
                        content={`Fill: ${sw.label}`}
                        side={selectionToolbarAnchor.tooltipSide}
                        tone={canvasTooltipTone}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateItem(selectedItem.id, { fillColor: sw.value }, { recordUndo: true })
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
                      <Tooltip
                        key={hex}
                        content="Border color"
                        side={selectionToolbarAnchor.tooltipSide}
                        tone={canvasTooltipTone}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateItem(selectedItem.id, { strokeColor: hex }, { recordUndo: true })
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
                          onUpdateItem(selectedItem.id, { strokeColor: hex }, { recordUndo: true })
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
                          onUpdateItem(selectedItem.id, { strokeWidth: w }, { recordUndo: true })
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

              {/* Arrow Connector Controls */}
              {selectedItem.kind === 'arrow' &&
                selectedItem.arrowData &&
                (() => {
                  const arrowData = selectedItem.arrowData;
                  const updateArrow = (patch: Partial<WhiteboardArrowData>) => {
                    const nextData: WhiteboardArrowData = { ...arrowData, ...patch };
                    const geom = computeArrowGeometry(nextData, allItems);
                    onUpdateItem(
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
                      <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                        <Tooltip
                          content="Straight arrow"
                          side={selectionToolbarAnchor.tooltipSide}
                          tone={canvasTooltipTone}
                        >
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
                        <Tooltip
                          content="Curved arrow"
                          side={selectionToolbarAnchor.tooltipSide}
                          tone={canvasTooltipTone}
                        >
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

                      <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                        {(
                          [
                            { id: 'solid', label: 'Solid line', dash: undefined },
                            { id: 'dashed', label: 'Dashed line', dash: '4 3' },
                            { id: 'dotted', label: 'Dotted line', dash: '1.2 3' },
                          ] as const
                        ).map((st) => (
                          <Tooltip
                            key={st.id}
                            content={st.label}
                            side={selectionToolbarAnchor.tooltipSide}
                            tone={canvasTooltipTone}
                          >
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

                      <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                        {(
                          [
                            { id: 'end', label: 'Single arrow' },
                            { id: 'both', label: 'Double arrow' },
                            { id: 'none', label: 'Connector line' },
                          ] as const
                        ).map((hd) => (
                          <Tooltip
                            key={hd.id}
                            content={hd.label}
                            side={selectionToolbarAnchor.tooltipSide}
                            tone={canvasTooltipTone}
                          >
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

                      <div className={`flex items-center gap-1 border-r pr-1.5 ${themePreset.borderClass}`}>
                        {SHAPE_STROKE_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              onUpdateItem(selectedItem.id, { strokeColor: hex }, { recordUndo: true })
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

                      <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                        {([2, 3, 5] as const).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() =>
                              onUpdateItem(selectedItem.id, { strokeWidth: w }, { recordUndo: true })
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
                        <Tooltip
                          content="Add or edit label"
                          side={selectionToolbarAnchor.tooltipSide}
                          tone={canvasTooltipTone}
                        >
                          <button
                            type="button"
                            onClick={() => onEditArrowLabel(selectedItem.id)}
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
                        onUpdateItem(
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

              {/* Icon Color Swatches */}
              {selectedItem.kind === 'sticker' &&
                selectedItem.stickerIcon &&
                (getBuiltInIconById(selectedItem.stickerIcon) ||
                  !isMulticolorIconifyId(selectedItem.stickerIcon)) && (
                  <div className={`flex items-center gap-1 border-r pr-2 ${themePreset.borderClass}`}>
                    {ICON_COLOR_SWATCHES.map((swatch) => {
                      const active = (selectedItem.color || '') === swatch.value;
                      const previewBg = swatch.value || (isDarkCanvas ? '#f1f5f9' : '#1e293b');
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
                              onUpdateItem(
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

              {/* Rotate Controls */}
              {isRotatableKind(selectedItem.kind) &&
                (() => {
                  const currentRot = Math.round(selectedItem.rotation || 0);
                  return (
                    <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                      <Tooltip
                        content="Rotate left 15°"
                        side={selectionToolbarAnchor.tooltipSide}
                        tone={canvasTooltipTone}
                      >
                        <button
                          type="button"
                          aria-label="Rotate left 15 degrees"
                          onClick={() =>
                            onRotateFromToolbar(selectedItem, normalizeRotationDeg(currentRot - 15))
                          }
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
                          onClick={() => onRotateFromToolbar(selectedItem, 0)}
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
                      <Tooltip
                        content="Rotate right 15°"
                        side={selectionToolbarAnchor.tooltipSide}
                        tone={canvasTooltipTone}
                      >
                        <button
                          type="button"
                          aria-label="Rotate right 15 degrees"
                          onClick={() =>
                            onRotateFromToolbar(selectedItem, normalizeRotationDeg(currentRot + 15))
                          }
                          className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                        >
                          <RotateCw className="size-3.5" />
                        </button>
                      </Tooltip>
                    </div>
                  );
                })()}

              {/* Layer Order */}
              <div className={`flex items-center gap-0.5 border-r pr-1.5 ${themePreset.borderClass}`}>
                <Tooltip
                  content={isSelectedAtFront ? 'Already at front' : 'Bring to front (Ctrl+])'}
                  side={selectionToolbarAnchor.tooltipSide}
                  tone={canvasTooltipTone}
                >
                  <button
                    type="button"
                    disabled={isSelectedAtFront}
                    onClick={() => onBringToFront(selectedItem.id)}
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
                    onClick={() => onSendToBack(selectedItem.id)}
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

              <Tooltip
                content="Duplicate (Ctrl+D)"
                side={selectionToolbarAnchor.tooltipSide}
                tone={canvasTooltipTone}
              >
                <button
                  type="button"
                  onClick={() => onDuplicateItem(selectedItem.id)}
                  className={`grid size-7 cursor-pointer place-items-center rounded-lg transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <Copy className="size-3.5" />
                </button>
              </Tooltip>

              <Tooltip
                content="Delete (Del)"
                side={selectionToolbarAnchor.tooltipSide}
                tone={canvasTooltipTone}
              >
                <button
                  type="button"
                  onClick={() => onDeleteItem(selectedItem.id)}
                  className="grid size-7 cursor-pointer place-items-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/15"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </Tooltip>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
