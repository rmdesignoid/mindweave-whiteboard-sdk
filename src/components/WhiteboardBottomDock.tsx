import { useEffect, useMemo, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Hand,
  Image as ImageIcon,
  Link2,
  MoreHorizontal,
  MousePointer2,
  Pencil,
  Play,
  Shapes,
  Smile,
  Sparkles,
  StickyNote,
  Type,
  X,
} from 'lucide-react';
import type { CanvasThemePreset } from '../lib/canvasThemes.js';
import {
  partitionDockTools,
  type DockPopoverMode,
  type DockToolMode,
} from '../lib/whiteboardDock.js';
import { PENCIL_COLORS, PENCIL_STROKE_WIDTHS } from '../lib/whiteboardDrawing.js';
import { Tooltip } from './Tooltip.js';

interface DockToolEntry {
  id: string;
  group: number;
  label: string;
  tooltip: string;
  ariaLabel: string;
  shortcut?: string;
  icon: ReactNode;
  isActive: boolean;
  onSelect: () => void;
}

export interface WhiteboardBottomDockProps {
  canEdit: boolean;
  isConnectorPending: boolean;
  tool: DockToolMode;
  spacePressed: boolean;
  activePopover: DockPopoverMode;
  canvasWidth: number;
  compactControls: boolean;
  themePreset: CanvasThemePreset;
  canvasTooltipTone: 'canvas-dark' | 'canvas-light';
  pencilColor: string;
  pencilWidth: number;
  onSelectTool: (next: DockToolMode | ((prev: DockToolMode) => DockToolMode)) => void;
  onSetActivePopover: (
    next: DockPopoverMode | ((prev: DockPopoverMode) => DockPopoverMode)
  ) => void;
  onAddText: () => void;
  onAddSticky: () => void;
  onOpenImagePopover: () => void;
  onOpenBrowserPopover: () => void;
  onOpenYoutubePopover: () => void;
  onToggleMorePopover: () => void;
  onSetPencilColor: (hex: string) => void;
  onSetPencilWidth: (width: number) => void;
}

export function WhiteboardBottomDock({
  canEdit,
  isConnectorPending,
  tool,
  spacePressed,
  activePopover,
  canvasWidth,
  compactControls,
  themePreset,
  canvasTooltipTone,
  pencilColor,
  pencilWidth,
  onSelectTool,
  onSetActivePopover,
  onAddText,
  onAddSticky,
  onOpenImagePopover,
  onOpenBrowserPopover,
  onOpenYoutubePopover,
  onToggleMorePopover,
  onSetPencilColor,
  onSetPencilWidth,
}: WhiteboardBottomDockProps) {
  const floatingIslandClass = themePreset.islandClass;
  const popoverClass = themePreset.popoverClass;

  const allDockTools = useMemo<DockToolEntry[]>(() => {
    const tools: DockToolEntry[] = [
      {
        id: 'select',
        group: 0,
        label: 'Select',
        tooltip: 'Select & move (V)',
        ariaLabel: 'Select tool',
        shortcut: 'V',
        icon: <MousePointer2 className="size-4" />,
        isActive: tool === 'select' && (!activePopover || activePopover === 'more'),
        onSelect: () => {
          onSelectTool('select');
          onSetActivePopover(null);
        },
      },
      {
        id: 'hand',
        group: 0,
        label: 'Pan canvas',
        tooltip: 'Pan canvas (H or Space)',
        ariaLabel: 'Hand pan tool',
        shortcut: 'H',
        icon: <Hand className="size-4" />,
        isActive: tool === 'hand' || spacePressed,
        onSelect: () => {
          onSelectTool('hand');
          onSetActivePopover(null);
        },
      },
    ];

    if (canEdit) {
      tools.push(
        {
          id: 'pencil',
          group: 0,
          label: 'Pencil',
          tooltip: 'Smooth pencil (P)',
          ariaLabel: 'Smooth pencil tool',
          shortcut: 'P',
          icon: <Pencil className="size-4" />,
          isActive: tool === 'pencil',
          onSelect: () => {
            onSelectTool((prev) => (prev === 'pencil' ? 'select' : 'pencil'));
            onSetActivePopover(null);
          },
        },
        {
          id: 'text',
          group: 1,
          label: 'Text',
          tooltip: 'Add text (T)',
          ariaLabel: 'Add text',
          shortcut: 'T',
          icon: <Type className="size-4" />,
          isActive: false,
          onSelect: () => {
            onSelectTool('select');
            onSetActivePopover(null);
            onAddText();
          },
        },
        {
          id: 'sticky',
          group: 1,
          label: 'Sticky note',
          tooltip: 'Add sticky note (S)',
          ariaLabel: 'Add sticky note',
          shortcut: 'S',
          icon: <StickyNote className="size-4" />,
          isActive: false,
          onSelect: () => {
            onSelectTool('select');
            onSetActivePopover(null);
            onAddSticky();
          },
        },
        {
          id: 'shapes',
          group: 1,
          label: 'Shapes',
          tooltip: 'Add shapes',
          ariaLabel: 'Add shapes',
          icon: <Shapes className="size-4" />,
          isActive: activePopover === 'shapes',
          onSelect: () => {
            onSelectTool('select');
            onSetActivePopover((p) => (p === 'shapes' ? null : 'shapes'));
          },
        },
        {
          id: 'arrow',
          group: 1,
          label: 'Arrow',
          tooltip: 'Arrow & connector (A)',
          ariaLabel: 'Arrow and connector tool',
          shortcut: 'A',
          icon: <ArrowUpRight className="size-4" />,
          isActive: tool === 'arrow',
          onSelect: () => {
            onSelectTool((prev) => (prev === 'arrow' ? 'select' : 'arrow'));
            onSetActivePopover(null);
          },
        },
        {
          id: 'widgets',
          group: 1,
          label: 'Widgets',
          tooltip: 'Classroom & group widgets',
          ariaLabel: 'Add interactive widget',
          icon: <Sparkles className="size-4" />,
          isActive: activePopover === 'widgets',
          onSelect: () => {
            onSelectTool('select');
            onSetActivePopover((p) => (p === 'widgets' ? null : 'widgets'));
          },
        },
        {
          id: 'image',
          group: 2,
          label: 'Image',
          tooltip: 'Add image (upload or URL)',
          ariaLabel: 'Add image',
          icon: <ImageIcon className="size-4" />,
          isActive: activePopover === 'image',
          onSelect: onOpenImagePopover,
        },
        {
          id: 'browser',
          group: 2,
          label: 'Web link',
          tooltip: 'Add web link card',
          ariaLabel: 'Add web link card',
          icon: <Link2 className="size-4" />,
          isActive: activePopover === 'browser',
          onSelect: onOpenBrowserPopover,
        },
        {
          id: 'youtube',
          group: 2,
          label: 'YouTube',
          tooltip: 'Embed YouTube player',
          ariaLabel: 'Embed YouTube video',
          icon: <Play className="size-4" />,
          isActive: activePopover === 'youtube',
          onSelect: onOpenYoutubePopover,
        },
        {
          id: 'stickers',
          group: 2,
          label: 'Stickers & Icons',
          tooltip: 'Stickers, Icons & GIFs (K)',
          ariaLabel: 'Stickers, icons, and GIFs',
          shortcut: 'K',
          icon: <Smile className="size-4" />,
          isActive: activePopover === 'stickers',
          onSelect: () => {
            onSelectTool('select');
            onSetActivePopover((p) => (p === 'stickers' ? null : 'stickers'));
          },
        }
      );
    }

    return tools;
  }, [
    activePopover,
    canEdit,
    onAddSticky,
    onAddText,
    onOpenBrowserPopover,
    onOpenImagePopover,
    onOpenYoutubePopover,
    onSelectTool,
    onSetActivePopover,
    spacePressed,
    tool,
  ]);

  const { visible: visibleTools, overflow: overflowTools } = useMemo(
    () => partitionDockTools(allDockTools, canvasWidth, compactControls),
    [allDockTools, canvasWidth, compactControls]
  );

  // Close the More popover immediately whenever the viewport widens enough to fit all tools
  useEffect(() => {
    if (activePopover === 'more' && overflowTools.length === 0) {
      onSetActivePopover(null);
    }
  }, [activePopover, overflowTools.length, onSetActivePopover]);

  const hasActiveOverflowTool = overflowTools.some((t) => t.isActive);

  return (
    <>
      {/* Floating Pencil Brush Controls Bar (when Pencil tool is active) */}
      <AnimatePresence>
        {tool === 'pencil' && canEdit && !activePopover && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.14 }}
            onPointerDown={(e) => e.stopPropagation()}
            className={`absolute bottom-20 left-1/2 z-30 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-2 gap-y-1.5 rounded-2xl border px-3 py-1.5 backdrop-blur-xl ${floatingIslandClass}`}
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
                  onClick={() => onSetPencilColor(hex)}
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
                  onClick={() => onSetPencilWidth(w)}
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
              onClick={() => onSelectTool('select')}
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
            className={`absolute bottom-20 left-1/2 z-30 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-2xl border px-3 py-1.5 backdrop-blur-xl ${floatingIslandClass}`}
          >
            <ArrowUpRight className="size-3.5 shrink-0 text-indigo-500" />
            <span
              role={isConnectorPending ? 'status' : undefined}
              className={`text-center text-[11px] font-medium ${themePreset.mutedTextClass}`}
            >
              {isConnectorPending ? 'Click a destination element to connect' : 'Drag to draw or connect · Alt for free draw'}
            </span>
            <div className={`h-4 w-px ${themePreset.dividerClass}`} />
            <button
              type="button"
              onClick={() => onSelectTool('select')}
              className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
            >
              {isConnectorPending ? 'Cancel connection' : 'Done'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Overflow "More Tools" Popover (only mounted while overflowTools is non-empty) */}
      <AnimatePresence>
        {activePopover === 'more' && overflowTools.length > 0 && (
          <motion.div
            key="more-tools"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.15 }}
            onPointerDown={(e) => e.stopPropagation()}
            className={`mw-whiteboard-tool-popover absolute bottom-20 left-1/2 z-[50] w-[320px] -translate-x-1/2 rounded-2xl border p-4 backdrop-blur-xl ${popoverClass}`}
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold">More tools</h3>
                <button
                  type="button"
                  onClick={() => onSetActivePopover(null)}
                  aria-label="Close more tools"
                  className={`cursor-pointer rounded-md p-1 transition-colors ${themePreset.mutedTextClass} ${themePreset.hoverClass}`}
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {overflowTools.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={t.onSelect}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition-colors hover:border-indigo-500/60 ${
                      t.isActive
                        ? `${themePreset.activeClass} border-indigo-500/40`
                        : `${themePreset.subSurfaceClass} ${themePreset.hoverClass}`
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0">{t.icon}</span>
                      <span className="truncate">{t.label}</span>
                    </span>
                    {t.shortcut && (
                      <kbd
                        className={`shrink-0 rounded px-1 py-0.5 font-mono text-[10px] font-semibold opacity-70 ${themePreset.mutedTextClass}`}
                      >
                        {t.shortcut}
                      </kbd>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Bottom Studio Creation Dock */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`mw-whiteboard-tools absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-2xl border p-1.5 backdrop-blur-xl ${floatingIslandClass} ${
          compactControls ? 'mw-whiteboard-tools-compact' : ''
        }`}
      >
        {visibleTools.map((t, idx) => (
          <div key={t.id} className="flex items-center gap-1">
            {idx > 0 && visibleTools[idx - 1].group !== t.group && (
              <div className={`mx-1 h-5 w-px ${themePreset.dividerClass}`} />
            )}
            <Tooltip content={t.tooltip} side="top" tone={canvasTooltipTone}>
              <button
                type="button"
                onClick={t.onSelect}
                aria-label={t.ariaLabel}
                className={`grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                  t.isActive
                    ? themePreset.activeClass
                    : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
                }`}
              >
                {t.icon}
              </button>
            </Tooltip>
          </div>
        ))}

        {overflowTools.length > 0 && (
          <Tooltip
            content={`More tools (${overflowTools.length})`}
            side="top"
            tone={canvasTooltipTone}
          >
            <button
              type="button"
              onClick={onToggleMorePopover}
              aria-label="More tools"
              aria-expanded={activePopover === 'more'}
              className={`relative grid size-9 cursor-pointer place-items-center rounded-xl transition-colors ${
                activePopover === 'more' || hasActiveOverflowTool
                  ? themePreset.activeClass
                  : `${themePreset.mutedTextClass} ${themePreset.hoverClass}`
              }`}
            >
              <MoreHorizontal className="size-4" />
              {hasActiveOverflowTool && activePopover !== 'more' && (
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-indigo-500"
                />
              )}
            </button>
          </Tooltip>
        )}
      </div>
    </>
  );
}
