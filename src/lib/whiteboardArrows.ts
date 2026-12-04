import type {
  WhiteboardArrowAnchor,
  WhiteboardArrowData,
  WhiteboardItemRecord,
} from '../types/whiteboard.js';

export interface WorldPoint {
  x: number;
  y: number;
}

export interface WorldBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export interface AnchorSnapTarget {
  itemId: string;
  anchor: WhiteboardArrowAnchor;
  x: number;
  y: number;
}

export interface ArrowGeometry {
  start: WorldPoint;
  end: WorldPoint;
  control: WorldPoint;
  mid: WorldPoint;
  bounds: { x: number; y: number; width: number; height: number };
  localStart: WorldPoint;
  localEnd: WorldPoint;
  localControl: WorldPoint;
  localMid: WorldPoint;
  svgPathLocal: string;
  svgPathWorld: string;
  startAngle: number; // angle pointing OUTWARD at start tip
  endAngle: number; // angle pointing OUTWARD at end tip
  isCurved: boolean;
}

const ALL_ANCHORS: readonly WhiteboardArrowAnchor[] = ['top', 'right', 'bottom', 'left'];
const BOUNDS_PADDING = 28;

export function isConnectableItem(item: WhiteboardItemRecord): boolean {
  return item.kind !== 'arrow' && item.kind !== 'drawing' && item.kind !== 'page';
}

export function getAnchorWorldPoint(
  box: WorldBox,
  anchor: WhiteboardArrowAnchor
): WorldPoint {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  let dx = 0;
  let dy = 0;
  if (anchor === 'top') dy = -box.height / 2;
  else if (anchor === 'bottom') dy = box.height / 2;
  else if (anchor === 'left') dx = -box.width / 2;
  else if (anchor === 'right') dx = box.width / 2;

  const rot = box.rotation || 0;
  if (rot === 0) {
    return { x: Math.round((cx + dx) * 10) / 10, y: Math.round((cy + dy) * 10) / 10 };
  }
  const rad = (rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: Math.round((cx + dx * cos - dy * sin) * 10) / 10,
    y: Math.round((cy + dx * sin + dy * cos) * 10) / 10,
  };
}

export function getElementAnchorPoints(box: WorldBox): Array<{
  anchor: WhiteboardArrowAnchor;
  x: number;
  y: number;
}> {
  return ALL_ANCHORS.map((anchor) => ({
    anchor,
    ...getAnchorWorldPoint(box, anchor),
  }));
}

/**
 * Finds the nearest magnetic anchor point on any connectable element within snap radius,
 * or the closest edge anchor when hovering directly over an element.
 */
export function findNearestSnapAnchor(
  worldPt: WorldPoint,
  items: WhiteboardItemRecord[],
  zoom: number,
  excludeIds?: Set<string>
): AnchorSnapTarget | null {
  const snapRadius = Math.max(18, Math.min(44, 28 / Math.max(0.35, zoom)));
  let best: AnchorSnapTarget | null = null;
  let bestDist = Infinity;

  for (const item of items) {
    if (!isConnectableItem(item)) continue;
    if (excludeIds?.has(item.id)) continue;

    // Fast AABB reject with generous margin
    const margin = snapRadius + Math.max(item.width, item.height) * 0.25;
    if (
      worldPt.x < item.x - margin ||
      worldPt.x > item.x + item.width + margin ||
      worldPt.y < item.y - margin ||
      worldPt.y > item.y + item.height + margin
    ) {
      continue;
    }

    const insideBox =
      worldPt.x >= item.x &&
      worldPt.x <= item.x + item.width &&
      worldPt.y >= item.y &&
      worldPt.y <= item.y + item.height;

    for (const anchor of ALL_ANCHORS) {
      const pt = getAnchorWorldPoint(item, anchor);
      const dist = Math.hypot(worldPt.x - pt.x, worldPt.y - pt.y);
      const threshold = insideBox ? Math.max(snapRadius, Math.min(item.width, item.height) * 0.65) : snapRadius;
      if (dist <= threshold && dist < bestDist) {
        bestDist = dist;
        best = { itemId: item.id, anchor, x: pt.x, y: pt.y };
      }
    }
  }

  return best;
}

export function resolveArrowEndpoints(
  arrowData: WhiteboardArrowData,
  itemsMap: Record<string, WhiteboardItemRecord>,
  liveRectOverrides?: Map<string, WorldBox>
): { start: WorldPoint; end: WorldPoint } {
  let start: WorldPoint = { x: arrowData.startX, y: arrowData.startY };
  let end: WorldPoint = { x: arrowData.endX, y: arrowData.endY };

  if (arrowData.startBinding) {
    const live = liveRectOverrides?.get(arrowData.startBinding.itemId);
    const target = live || itemsMap[arrowData.startBinding.itemId];
    if (target) {
      start = getAnchorWorldPoint(target, arrowData.startBinding.anchor);
    }
  }
  if (arrowData.endBinding) {
    const live = liveRectOverrides?.get(arrowData.endBinding.itemId);
    const target = live || itemsMap[arrowData.endBinding.itemId];
    if (target) {
      end = getAnchorWorldPoint(target, arrowData.endBinding.anchor);
    }
  }

  return { start, end };
}

export function computeArrowGeometry(
  arrowData: WhiteboardArrowData,
  itemsMap: Record<string, WhiteboardItemRecord>,
  liveRectOverrides?: Map<string, WorldBox>
): ArrowGeometry {
  const { start, end } = resolveArrowEndpoints(arrowData, itemsMap, liveRectOverrides);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  // Unit perpendicular normal (left-hand normal of chord)
  const nx = -dy / len;
  const ny = dx / len;

  const isCurved = arrowData.curveType === 'curved' && Math.abs(arrowData.curveOffset || 0) >= 0.5;
  const offset = isCurved ? arrowData.curveOffset : 0;

  const chordMidX = (start.x + end.x) / 2;
  const chordMidY = (start.y + end.y) / 2;

  // For quadratic Bezier, B(0.5) = chordMid + 0.5 * (C - chordMid).
  // Setting C = chordMid + normal * (2 * offset) ensures B(0.5) sits exactly at chordMid + normal * offset!
  const mid: WorldPoint = {
    x: Math.round((chordMidX + nx * offset) * 10) / 10,
    y: Math.round((chordMidY + ny * offset) * 10) / 10,
  };
  const control: WorldPoint = {
    x: Math.round((chordMidX + nx * offset * 2) * 10) / 10,
    y: Math.round((chordMidY + ny * offset * 2) * 10) / 10,
  };

  // Bounding box covers start, end, and mid (Bezier hull stays within start, end, control;
  // using min/max of start, end, mid, and control guarantees full curve coverage)
  const minX = Math.min(start.x, end.x, mid.x, isCurved ? (start.x + end.x + control.x * 2) / 4 : start.x) - BOUNDS_PADDING;
  const minY = Math.min(start.y, end.y, mid.y, isCurved ? (start.y + end.y + control.y * 2) / 4 : start.y) - BOUNDS_PADDING;
  const maxX = Math.max(start.x, end.x, mid.x, isCurved ? (start.x + end.x + control.x * 2) / 4 : end.x) + BOUNDS_PADDING;
  const maxY = Math.max(start.y, end.y, mid.y, isCurved ? (start.y + end.y + control.y * 2) / 4 : end.y) + BOUNDS_PADDING;

  const bounds = {
    x: Math.round(minX * 10) / 10,
    y: Math.round(minY * 10) / 10,
    width: Math.max(32, Math.round((maxX - minX) * 10) / 10),
    height: Math.max(32, Math.round((maxY - minY) * 10) / 10),
  };

  const localStart: WorldPoint = {
    x: Math.round((start.x - bounds.x) * 10) / 10,
    y: Math.round((start.y - bounds.y) * 10) / 10,
  };
  const localEnd: WorldPoint = {
    x: Math.round((end.x - bounds.x) * 10) / 10,
    y: Math.round((end.y - bounds.y) * 10) / 10,
  };
  const localControl: WorldPoint = {
    x: Math.round((control.x - bounds.x) * 10) / 10,
    y: Math.round((control.y - bounds.y) * 10) / 10,
  };
  const localMid: WorldPoint = {
    x: Math.round((mid.x - bounds.x) * 10) / 10,
    y: Math.round((mid.y - bounds.y) * 10) / 10,
  };

  const svgPathLocal = isCurved
    ? `M ${localStart.x} ${localStart.y} Q ${localControl.x} ${localControl.y} ${localEnd.x} ${localEnd.y}`
    : `M ${localStart.x} ${localStart.y} L ${localEnd.x} ${localEnd.y}`;

  const svgPathWorld = isCurved
    ? `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`
    : `M ${start.x} ${start.y} L ${end.x} ${end.y}`;

  // Tangent at end: (end - control) when curved, else (end - start)
  const endTx = isCurved ? end.x - control.x : dx;
  const endTy = isCurved ? end.y - control.y : dy;
  const endAngle = Math.atan2(endTy || dy, endTx || dx);

  // Outward tangent at start: (start - control) when curved, else (start - end)
  const startTx = isCurved ? start.x - control.x : -dx;
  const startTy = isCurved ? start.y - control.y : -dy;
  const startAngle = Math.atan2(startTy || -dy, startTx || -dx);

  return {
    start,
    end,
    control,
    mid,
    bounds,
    localStart,
    localEnd,
    localControl,
    localMid,
    svgPathLocal,
    svgPathWorld,
    startAngle,
    endAngle,
    isCurved,
  };
}

/**
 * Projects a dragged midpoint world coordinate onto the chord normal to compute curveOffset.
 * Snaps gently to 0 when within 6 world px of a straight line.
 */
export function projectMidpointToCurveOffset(
  start: WorldPoint,
  end: WorldPoint,
  worldPt: WorldPoint
): { curveType: 'straight' | 'curved'; curveOffset: number } {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  const signed = (worldPt.x - midX) * nx + (worldPt.y - midY) * ny;
  if (Math.abs(signed) < 6) {
    return { curveType: 'straight', curveOffset: 0 };
  }
  const clamped = Math.max(-800, Math.min(800, Math.round(signed * 10) / 10));
  return { curveType: 'curved', curveOffset: clamped };
}

/**
 * Generates an open crisp SVG chevron arrowhead path pointing along `angleRad` with tip at (tipX, tipY).
 */
export function buildArrowHeadPath(
  tipX: number,
  tipY: number,
  angleRad: number,
  strokeWidth = 3
): string {
  const headLen = Math.max(11, Math.min(22, 9 + strokeWidth * 2.1));
  const spread = Math.PI / 6.2; // ~29 degrees
  const x1 = Math.round((tipX - headLen * Math.cos(angleRad - spread)) * 10) / 10;
  const y1 = Math.round((tipY - headLen * Math.sin(angleRad - spread)) * 10) / 10;
  const x2 = Math.round((tipX - headLen * Math.cos(angleRad + spread)) * 10) / 10;
  const y2 = Math.round((tipY - headLen * Math.sin(angleRad + spread)) * 10) / 10;
  return `M ${x1} ${y1} L ${tipX} ${tipY} L ${x2} ${y2}`;
}

export function getArrowStrokeDasharray(
  strokeStyle: WhiteboardArrowData['strokeStyle'],
  strokeWidth = 3
): string | undefined {
  if (strokeStyle === 'dashed') {
    const dash = Math.max(8, strokeWidth * 3.2);
    const gap = Math.max(6, strokeWidth * 2.2);
    return `${dash} ${gap}`;
  }
  if (strokeStyle === 'dotted') {
    const gap = Math.max(6, strokeWidth * 2.4);
    return `1 ${gap}`;
  }
  return undefined;
}
