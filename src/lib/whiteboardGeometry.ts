import type { WhiteboardItemKind } from '../types/whiteboard.js';

export interface SnapGuideLine {
  orientation: 'v' | 'h';
  pos: number;
  from: number;
  to: number;
}

export interface WorldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewportTransform {
  x: number;
  y: number;
  zoom: number;
}

export interface Size2D {
  width: number;
  height: number;
}

export interface SelectionToolbarAnchor {
  left: number;
  top: number;
  placement: 'above' | 'below' | 'clamped';
  caretOffsetX: number;
  tooltipSide: 'top' | 'bottom';
}

export interface MultiSelectToolbarAnchor {
  left: number;
  top: number;
}

/**
 * Wraps any rotation angle into the canonical (-180, 180] degree range and eliminates -0.
 */
export function normalizeRotationDeg(deg: number): number {
  let wrapped = (((deg + 180) % 360) + 360) % 360 - 180;
  if (wrapped === -180) wrapped = 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

/**
 * Applies optional Shift 15-degree quantization or subtle magnetic snapping near cardinal angles.
 */
export function snapRotationAngle(
  rawDeg: number,
  shiftPressed: boolean,
  cardinalToleranceDeg = 4
): number {
  const normalized = normalizeRotationDeg(rawDeg);
  if (shiftPressed) {
    return normalizeRotationDeg(Math.round(normalized / 15) * 15);
  }
  const cardinals = [0, 90, -90, 180];
  const snapped = cardinals.find(
    (c) => Math.abs(normalizeRotationDeg(normalized - c)) <= cardinalToleranceDeg
  );
  return snapped !== undefined ? snapped : Math.round(normalized);
}

/**
 * Determines whether an item kind supports direct rotation handles and toolbar rotation controls.
 */
export function isRotatableKind(kind: WhiteboardItemKind): boolean {
  return kind === 'sticker' || kind === 'sticky' || kind === 'shape' || kind === 'drawing';
}

/**
 * Computes the axis-aligned bounding box dimensions of a rectangle rotated by `rotationDeg`.
 */
export function computeRotatedAabb(width: number, height: number, rotationDeg: number): Size2D {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    width: width * cos + height * sin,
    height: width * sin + height * cos,
  };
}

/**
 * Solves the screen-space anchor for the contextual floating selection toolbar,
 * placing it above the selected item when room allows, flipping below when near the top,
 * or clamping safely inside the canvas bounds while keeping the directional caret aligned.
 */
export function computeSelectionToolbarAnchor(params: {
  box: WorldRect;
  rotationDeg: number;
  viewport: ViewportTransform;
  canvasSize: Size2D;
  toolbarSize: Size2D;
}): SelectionToolbarAnchor | null {
  const { box, rotationDeg, viewport, canvasSize, toolbarSize } = params;
  const aabb = computeRotatedAabb(box.width, box.height, rotationDeg);
  const worldCenterX = box.x + box.width / 2;
  const worldCenterY = box.y + box.height / 2;

  const screenCenterX = worldCenterX * viewport.zoom + viewport.x;
  const screenLeft = (worldCenterX - aabb.width / 2) * viewport.zoom + viewport.x;
  const screenRight = (worldCenterX + aabb.width / 2) * viewport.zoom + viewport.x;
  const screenTop = (worldCenterY - aabb.height / 2) * viewport.zoom + viewport.y;
  const screenBottom = (worldCenterY + aabb.height / 2) * viewport.zoom + viewport.y;

  // Hide toolbar when the selected element has been panned completely out of view
  if (
    screenRight < -24 ||
    screenLeft > canvasSize.width + 24 ||
    screenBottom < -24 ||
    screenTop > canvasSize.height + 24
  ) {
    return null;
  }

  const TOOLBAR_HEIGHT = Math.max(40, toolbarSize.height);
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

  const maxHalfW = Math.max(100, (canvasSize.width - 24) / 2);
  const halfW = Math.min(toolbarSize.width / 2, maxHalfW);
  const left = Math.max(halfW + 12, Math.min(canvasSize.width - halfW - 12, screenCenterX));
  const caretOffsetX = Math.max(-halfW + 18, Math.min(halfW - 18, screenCenterX - left));

  return {
    left: Math.round(left),
    top: Math.round(top),
    placement,
    caretOffsetX: Math.round(caretOffsetX),
    tooltipSide: placement === 'below' ? 'bottom' : 'top',
  };
}

/**
 * Solves the clamped screen-space anchor for the multi-select group action bar.
 */
export function computeMultiSelectToolbarAnchor(params: {
  bounds: WorldRect;
  viewport: ViewportTransform;
  canvasSize: Size2D;
}): MultiSelectToolbarAnchor {
  const { bounds, viewport, canvasSize } = params;
  const screenCenterX = (bounds.x + bounds.width / 2) * viewport.zoom + viewport.x;
  const screenTop = bounds.y * viewport.zoom + viewport.y;
  const screenBottom = (bounds.y + bounds.height) * viewport.zoom + viewport.y;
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
  const maxHalfW = Math.max(100, (canvasSize.width - 24) / 2);
  const halfW = Math.min(115, maxHalfW);
  const left = Math.max(halfW + 12, Math.min(canvasSize.width - halfW - 12, screenCenterX));
  return { left: Math.round(left), top: Math.round(top) };
}

/**
 * Computes magnetic edge/center alignment offsets and guide lines against sibling page items.
 */
export function computeSnapAlignment(
  movingBox: WorldRect,
  excludeIds: ReadonlySet<string>,
  pageItems: ReadonlyArray<WorldRect & { id: string }>,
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
