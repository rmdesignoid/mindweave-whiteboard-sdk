import type { WhiteboardItemRecord } from '../types/whiteboard.js';

/**
 * Deterministic bottom-to-top layer order used across the Whiteboard canvas,
 * mini-thumbnails, and layer reordering operations.
 */
export function compareWhiteboardLayerAsc(
  a: WhiteboardItemRecord,
  b: WhiteboardItemRecord
): number {
  if (a.zIndex !== b.zIndex) return a.zIndex - b.zIndex;
  if (a.updatedAtMs !== b.updatedAtMs) return a.updatedAtMs - b.updatedAtMs;
  return a.id.localeCompare(b.id);
}

/**
 * Top-to-bottom layer order for the Elements panel (highest layer at top).
 */
export function compareWhiteboardLayerDesc(
  a: WhiteboardItemRecord,
  b: WhiteboardItemRecord
): number {
  return compareWhiteboardLayerAsc(b, a);
}
