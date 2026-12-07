export type DockToolMode = 'select' | 'hand' | 'pencil' | 'arrow';
export type DockPopoverMode =
  | 'image'
  | 'browser'
  | 'youtube'
  | 'stickers'
  | 'shapes'
  | 'widgets'
  | 'more'
  | null;

export interface DockGroupItem {
  group: number;
}

export interface DockLayoutMetrics {
  pad: number;
  buttonWidth: number;
  gap: number;
  dividerWidth: number;
  moreReserve: number;
}

export const DEFAULT_DOCK_METRICS: Readonly<DockLayoutMetrics> = {
  pad: 14,
  buttonWidth: 36,
  gap: 4,
  dividerWidth: 13,
  moreReserve: 42,
};

/**
 * Computes the safe horizontal width available for the centered bottom dock
 * without colliding with the bottom-left zoom pill or bottom-right elements toggle.
 */
export function getDockAvailableWidth(canvasWidth: number, isCompact: boolean): number {
  const safeWidth = Number.isFinite(canvasWidth) ? canvasWidth : 0;
  return isCompact
    ? Math.max(96, safeWidth - 144)
    : Math.max(240, safeWidth - 360);
}

/**
 * Computes how many leading dock tools fit inside `availableWidth` without clipping.
 * Returns `tools.length` when all tools fit; otherwise reserves room for the
 * overflow "More (...)" button and guarantees at least one primary tool remains visible.
 */
export function computeDockVisibleCount(
  tools: ReadonlyArray<DockGroupItem>,
  availableWidth: number,
  metrics: Readonly<DockLayoutMetrics> = DEFAULT_DOCK_METRICS
): number {
  if (tools.length === 0) return 0;

  const { pad, buttonWidth, gap, dividerWidth, moreReserve } = metrics;

  let fullWidth = pad;
  for (let i = 0; i < tools.length; i += 1) {
    if (i > 0) {
      fullWidth += gap;
      if (tools[i].group !== tools[i - 1].group) fullWidth += dividerWidth;
    }
    fullWidth += buttonWidth;
  }
  if (fullWidth <= availableWidth) return tools.length;

  let used = pad;
  let visible = 0;
  for (let i = 0; i < tools.length; i += 1) {
    let cost = buttonWidth;
    if (i > 0) {
      cost += gap;
      if (tools[i].group !== tools[i - 1].group) cost += dividerWidth;
    }
    if (used + cost + moreReserve <= availableWidth) {
      used += cost;
      visible += 1;
    } else {
      break;
    }
  }
  return Math.max(Math.min(1, tools.length), visible);
}

/**
 * Splits a canonical tool list into visible dock buttons and overflow popover items.
 */
export function partitionDockTools<T extends DockGroupItem>(
  tools: ReadonlyArray<T>,
  canvasWidth: number,
  isCompact: boolean
): { visible: T[]; overflow: T[]; availableWidth: number } {
  const availableWidth = getDockAvailableWidth(canvasWidth, isCompact);
  const visibleCount = computeDockVisibleCount(tools, availableWidth);
  return {
    visible: tools.slice(0, visibleCount),
    overflow: tools.slice(visibleCount),
    availableWidth,
  };
}
