import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpRight,
  ArrowUpToLine,
  BarChart3,
  CheckSquare,
  Copy,
  Crosshair,
  Dices,
  Film,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Link2,
  Pencil,
  Play,
  Search,
  Shapes,
  Smile,
  StickyNote,
  Timer,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { reorderArray, usePointerReorder } from '../hooks/usePointerReorder.js';
import type { CanvasThemePreset } from '../lib/canvasThemes.js';
import { compareWhiteboardLayerDesc } from '../lib/whiteboardLayers.js';
import { getHostnameLabel, getStickerById } from '../lib/whiteboardStickers.js';
import type {
  ChecklistWidgetData,
  PollWidgetData,
  SpinnerWidgetData,
  WhiteboardItemRecord,
} from '../types/whiteboard.js';

interface WhiteboardElementsPanelProps {
  id: string;
  open: boolean;
  compact: boolean;
  items: WhiteboardItemRecord[];
  selectedId: string | null;
  selectedIds?: Set<string>;
  canEdit: boolean;
  themePreset: CanvasThemePreset;
  onClose: () => void;
  onSelect: (itemId: string) => void;
  onFocusItem: (item: WhiteboardItemRecord) => void;
  onMoveStep: (itemId: string, direction: 'up' | 'down') => void;
  onReorderLayers?: (orderedIdsTopToBottom: string[]) => void;
  onBringToFront: (itemId: string) => void;
  onSendToBack: (itemId: string) => void;
  onDuplicate: (itemId: string) => void;
  onDelete: (itemId: string) => void;
}

function getItemLabel(item: WhiteboardItemRecord): string {
  switch (item.kind) {
    case 'text':
      return item.text?.trim().split('\n')[0]?.slice(0, 42) || 'Text block';
    case 'sticky':
      return item.text?.trim().split('\n')[0]?.slice(0, 42) || 'Sticky note';
    case 'image':
      return item.title || 'Image';
    case 'browser':
      return item.title || getHostnameLabel(item.url);
    case 'youtube':
      return item.title || 'YouTube Video';
    case 'sticker':
      return item.title || getStickerById(item.stickerId)?.label || 'Sticker';
    case 'gif':
      return item.title || 'GIF';
    case 'arrow':
      return item.text?.trim().slice(0, 36) || (item.arrowData?.curveType === 'curved' ? 'Curved Arrow' : 'Arrow');
    case 'shape': {
      const label = item.text?.trim().split('\n')[0]?.slice(0, 32);
      if (label) return label;
      const names: Record<string, string> = {
        rectangle: 'Rectangle',
        rounded: 'Rounded Box',
        circle: 'Circle',
        diamond: 'Diamond',
        triangle: 'Triangle',
        'arrow-right': 'Arrow',
      };
      return names[item.shapeType || 'rounded'] || 'Shape';
    }
    case 'drawing':
      return 'Freehand sketch';
    case 'widget': {
      if (item.widgetType === 'timer') return 'Session Timer';
      if (item.widgetType === 'poll') {
        const d = item.widgetData as PollWidgetData | undefined;
        return d?.question?.slice(0, 36) || 'Live Poll';
      }
      if (item.widgetType === 'spinner') {
        const d = item.widgetData as SpinnerWidgetData | undefined;
        return d?.title?.slice(0, 36) || 'Random Picker';
      }
      const d = item.widgetData as ChecklistWidgetData | undefined;
      return d?.title?.slice(0, 36) || 'Group Checklist';
    }
    default:
      return 'Element';
  }
}

function getItemKindTag(item: WhiteboardItemRecord): string {
  switch (item.kind) {
    case 'text':
      return 'Text';
    case 'sticky':
      return 'Sticky';
    case 'image':
      return 'Image';
    case 'browser':
      return 'Link';
    case 'youtube':
      return 'YouTube';
    case 'sticker':
      return item.stickerIcon ? 'SVG' : 'Sticker';
    case 'gif':
      return 'GIF';
    case 'arrow':
      return item.arrowData?.curveType === 'curved' ? 'Curved' : 'Arrow';
    case 'shape':
      return 'Shape';
    case 'drawing':
      return 'Sketch';
    case 'widget':
      return item.widgetType === 'timer'
        ? 'Timer'
        : item.widgetType === 'poll'
        ? 'Poll'
        : item.widgetType === 'spinner'
        ? 'Picker'
        : 'Checklist';
    default:
      return 'Item';
  }
}

function renderItemIcon(item: WhiteboardItemRecord) {
  switch (item.kind) {
    case 'text':
      return <Type className="size-3.5" />;
    case 'sticky':
      return <StickyNote className="size-3.5" />;
    case 'image':
      return <ImageIcon className="size-3.5" />;
    case 'browser':
      return <Link2 className="size-3.5" />;
    case 'youtube':
      return <Play className="size-3.5" />;
    case 'sticker':
      return <Smile className="size-3.5" />;
    case 'gif':
      return <Film className="size-3.5" />;
    case 'arrow':
      return <ArrowUpRight className="size-3.5" />;
    case 'shape':
      return <Shapes className="size-3.5" />;
    case 'drawing':
      return <Pencil className="size-3.5" />;
    case 'widget':
      if (item.widgetType === 'timer') return <Timer className="size-3.5" />;
      if (item.widgetType === 'poll') return <BarChart3 className="size-3.5" />;
      if (item.widgetType === 'spinner') return <Dices className="size-3.5" />;
      return <CheckSquare className="size-3.5" />;
    default:
      return <Layers className="size-3.5" />;
  }
}

export function WhiteboardElementsPanel({
  id,
  open,
  compact,
  items,
  selectedId,
  selectedIds,
  canEdit,
  themePreset,
  onClose,
  onSelect,
  onFocusItem,
  onMoveStep,
  onReorderLayers,
  onBringToFront,
  onSendToBack,
  onDuplicate,
  onDelete,
}: WhiteboardElementsPanelProps) {
  const [filterText, setFilterText] = useState('');
  const isFiltered = filterText.trim().length > 0;

  // Top-most layer first (highest zIndex at top)
  const orderedLayers = useMemo(() => {
    const desc = [...items].sort(compareWhiteboardLayerDesc);
    const q = filterText.trim().toLowerCase();
    if (!q) return desc;
    return desc.filter((item) => {
      const label = getItemLabel(item).toLowerCase();
      const tag = getItemKindTag(item).toLowerCase();
      return label.includes(q) || tag.includes(q);
    });
  }, [filterText, items]);

  const canDragLayers = Boolean(canEdit && onReorderLayers && !isFiltered && orderedLayers.length > 1);

  const {
    draggingIndex,
    registerRowRef,
    startDrag,
    isEffectiveDropBefore,
    isEffectiveDropAfterLast,
    wasJustDragging,
  } = usePointerReorder({
    count: orderedLayers.length,
    enabled: canDragLayers,
    onReorder: (fromIdx, toIdx) => {
      if (!onReorderLayers) return;
      const nextIds = reorderArray(
        orderedLayers.map((it) => it.id),
        fromIdx,
        toIdx
      );
      onReorderLayers(nextIds);
    },
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          id={id}
          initial={{ opacity: 0, x: 16, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 16, scale: 0.98 }}
          transition={{ duration: 0.16 }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Board elements and layers"
          className={`mw-whiteboard-elements-panel absolute right-4 z-[50] flex w-72 flex-col overflow-hidden rounded-2xl border backdrop-blur-xl ${themePreset.popoverClass} ${compact ? 'mw-whiteboard-elements-popover bottom-[7.75rem]' : 'bottom-[68px]'}`}
        >
          {/* Header */}
          <div className={`flex shrink-0 items-center justify-between border-b px-3.5 py-2.5 ${themePreset.borderClass}`}>
            <div className="flex items-center gap-2">
              <Layers className="size-4 opacity-80" />
              <h3 className="font-display text-xs font-semibold">Elements</h3>
              <span className={`text-[11px] font-medium tabular-nums ${themePreset.mutedTextClass}`}>
                · {items.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close elements panel"
              className={`grid size-6 cursor-pointer place-items-center rounded-md transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
            >
              <X className="size-3.5" />
            </button>
          </div>

          {/* Filter Input */}
          {items.length > 4 && (
            <div className={`shrink-0 border-b px-3 py-2 ${themePreset.borderClass}`}>
              <div className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 ${themePreset.subSurfaceClass}`}>
                <Search className={`size-3 shrink-0 ${themePreset.mutedTextClass}`} />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter elements…"
                  className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none select-text"
                />
                {filterText && (
                  <button
                    type="button"
                    onClick={() => setFilterText('')}
                    className={`cursor-pointer transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
              {isFiltered && canEdit && (
                <p className={`mt-1.5 text-[10px] ${themePreset.mutedTextClass}`}>
                  Clear filter to drag layers into order.
                </p>
              )}
            </div>
          )}

          {/* Layer List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {orderedLayers.length === 0 ? (
              <div className={`flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center ${themePreset.mutedTextClass}`}>
                <Layers className="size-5 opacity-45" />
                <p className="text-xs font-medium">
                  {items.length === 0 ? 'No elements on this board yet' : 'No matching elements'}
                </p>
                <p className="text-[11px] opacity-70">
                  {items.length === 0
                    ? 'Add text, shapes, sketches, or widgets from the dock below.'
                    : 'Try another filter term.'}
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                {orderedLayers.map((item, idx) => {
                  const isSelected = selectedId === item.id || Boolean(selectedIds?.has(item.id));
                  const isDragged = draggingIndex === idx;
                  const swatchColor =
                    item.kind === 'sticky'
                      ? item.color
                      : item.kind === 'shape'
                      ? item.strokeColor || item.fillColor
                      : item.kind === 'drawing' || item.kind === 'arrow'
                      ? item.strokeColor
                      : undefined;

                  return (
                    <div
                      key={item.id}
                      ref={registerRowRef(idx)}
                      className="relative"
                    >
                      {isEffectiveDropBefore(idx) && (
                        <div className="pointer-events-none absolute -top-0.5 left-2 right-2 z-20 h-0.5 rounded-full bg-indigo-500" />
                      )}
                      <div
                        onPointerDown={(e) => {
                          if (!canDragLayers) return;
                          if ((e.target as HTMLElement).closest('button')) return;
                          startDrag(e, idx, { preventDefaultOnDown: false });
                        }}
                        onClick={() => {
                          if (wasJustDragging()) return;
                          onSelect(item.id);
                        }}
                        onDoubleClick={() => {
                          if (wasJustDragging()) return;
                          onFocusItem(item);
                        }}
                        className={`group flex items-center gap-1.5 rounded-xl px-1.5 py-1.5 transition-all ${
                          canDragLayers ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                        } ${isSelected ? themePreset.activeClass : themePreset.hoverClass} ${
                          isDragged ? 'scale-[0.985] opacity-45 ring-1 ring-indigo-500/45' : ''
                        }`}
                      >
                        {canDragLayers && (
                          <button
                            type="button"
                            onPointerDown={(e) => startDrag(e, idx)}
                            aria-label={`Drag to reorder ${getItemLabel(item)}`}
                            title="Drag to reorder layer"
                            className={`grid size-4 shrink-0 cursor-grab place-items-center opacity-35 transition-opacity group-hover:opacity-80 hover:!opacity-100 active:cursor-grabbing ${themePreset.mutedTextClass}`}
                          >
                            <GripVertical className="size-3" />
                          </button>
                        )}

                        <span
                          className={`grid size-6 shrink-0 place-items-center rounded-lg border ${
                            isSelected
                              ? 'border-current/20 bg-current/10'
                              : `${themePreset.subSurfaceClass} ${themePreset.mutedTextClass}`
                          }`}
                        >
                          {renderItemIcon(item)}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-medium">
                              {getItemLabel(item)}
                            </span>
                            {swatchColor && swatchColor !== 'transparent' && (
                              <span
                                className="size-2 shrink-0 rounded-full border border-slate-400/40"
                                style={{ backgroundColor: swatchColor }}
                              />
                            )}
                          </div>
                          <p className={`text-[10px] ${isSelected ? 'opacity-80' : themePreset.mutedTextClass}`}>
                            {getItemKindTag(item)}
                          </p>
                        </div>

                        {/* Quick Row Actions */}
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onFocusItem(item);
                            }}
                            title="Locate on canvas"
                            aria-label="Locate on canvas"
                            className={`grid size-6 cursor-pointer place-items-center rounded-md transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                          >
                            <Crosshair className="size-3" />
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onMoveStep(item.id, 'up');
                                }}
                                title="Bring forward"
                                aria-label="Bring forward"
                                className={`grid size-6 cursor-pointer place-items-center rounded-md transition-colors disabled:opacity-25 ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                              >
                                <ArrowUp className="size-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === orderedLayers.length - 1}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onMoveStep(item.id, 'down');
                                }}
                                title="Send backward"
                                aria-label="Send backward"
                                className={`grid size-6 cursor-pointer place-items-center rounded-md transition-colors disabled:opacity-25 ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                              >
                                <ArrowDown className="size-3" />
                              </button>
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDelete(item.id);
                                }}
                                title="Delete element"
                                aria-label="Delete element"
                                className="grid size-6 cursor-pointer place-items-center rounded-md text-rose-500 transition-colors hover:bg-rose-500/15"
                              >
                                <Trash2 className="size-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      {idx === orderedLayers.length - 1 && isEffectiveDropAfterLast(orderedLayers.length) && (
                        <div className="pointer-events-none absolute -bottom-0.5 left-2 right-2 z-20 h-0.5 rounded-full bg-indigo-500" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Element Layer Bar */}
          {selectedId && canEdit && items.some((it) => it.id === selectedId) && (
            <div className={`flex shrink-0 items-center justify-between gap-1 border-t px-2.5 py-2 ${themePreset.subSurfaceClass}`}>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onBringToFront(selectedId)}
                  title="Bring to front"
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <ArrowUpToLine className="size-3" />
                  <span>Front</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendToBack(selectedId)}
                  title="Send to back"
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <ArrowDownToLine className="size-3" />
                  <span>Back</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => onDuplicate(selectedId)}
                title="Duplicate selected"
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
              >
                <Copy className="size-3" />
                <span>Copy</span>
              </button>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
