import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeMultiSelectToolbarAnchor,
  computeRotatedAabb,
  computeSelectionToolbarAnchor,
  computeSnapAlignment,
  isRotatableKind,
  normalizeRotationDeg,
  snapRotationAngle,
} from '../src/lib/whiteboardGeometry.ts';

describe('whiteboardGeometry', () => {
  it('normalizes rotation angles into (-180, 180] and eliminates -0', () => {
    assert.equal(normalizeRotationDeg(0), 0);
    assert.ok(!Object.is(normalizeRotationDeg(-0), -0));
    assert.equal(normalizeRotationDeg(-180), 180);
    assert.equal(normalizeRotationDeg(180), 180);
    assert.equal(normalizeRotationDeg(375), 15);
    assert.equal(normalizeRotationDeg(-195), 165);
  });

  it('snaps rotation angles to 15-degree steps with Shift and cardinal angles without Shift', () => {
    assert.equal(snapRotationAngle(22, true), 15);
    assert.equal(snapRotationAngle(23, true), 30);
    assert.equal(snapRotationAngle(88, false), 90);
    assert.equal(snapRotationAngle(-3, false), 0);
    assert.equal(snapRotationAngle(43.4, false), 43);
  });

  it('identifies rotatable item kinds accurately', () => {
    assert.equal(isRotatableKind('sticker'), true);
    assert.equal(isRotatableKind('sticky'), true);
    assert.equal(isRotatableKind('shape'), true);
    assert.equal(isRotatableKind('drawing'), true);
    assert.equal(isRotatableKind('text'), false);
    assert.equal(isRotatableKind('arrow'), false);
    assert.equal(isRotatableKind('widget'), false);
  });

  it('computes rotated AABB dimensions accurately', () => {
    const unrotated = computeRotatedAabb(200, 100, 0);
    assert.equal(Math.round(unrotated.width), 200);
    assert.equal(Math.round(unrotated.height), 100);

    const quarterTurn = computeRotatedAabb(200, 100, 90);
    assert.equal(Math.round(quarterTurn.width), 100);
    assert.equal(Math.round(quarterTurn.height), 200);
  });

  it('places selection toolbar above, flips below near top, and hides offscreen', () => {
    const viewport = { x: 0, y: 0, zoom: 1 };
    const canvasSize = { width: 1000, height: 700 };
    const toolbarSize = { width: 320, height: 44 };

    const above = computeSelectionToolbarAnchor({
      box: { x: 400, y: 300, width: 120, height: 100 },
      rotationDeg: 0,
      viewport,
      canvasSize,
      toolbarSize,
    });
    assert.ok(above);
    assert.equal(above.placement, 'above');
    assert.equal(above.tooltipSide, 'top');

    const below = computeSelectionToolbarAnchor({
      box: { x: 400, y: 80, width: 120, height: 100 },
      rotationDeg: 0,
      viewport,
      canvasSize,
      toolbarSize,
    });
    assert.ok(below);
    assert.equal(below.placement, 'below');
    assert.equal(below.tooltipSide, 'bottom');

    const offscreen = computeSelectionToolbarAnchor({
      box: { x: -500, y: -500, width: 100, height: 100 },
      rotationDeg: 0,
      viewport,
      canvasSize,
      toolbarSize,
    });
    assert.equal(offscreen, null);
  });

  it('clamps selection and multi-select toolbars inside narrow canvases', () => {
    const anchor = computeSelectionToolbarAnchor({
      box: { x: 20, y: 260, width: 80, height: 80 },
      rotationDeg: 0,
      viewport: { x: 0, y: 0, zoom: 1 },
      canvasSize: { width: 340, height: 600 },
      toolbarSize: { width: 310, height: 84 },
    });
    assert.ok(anchor);
    assert.ok(anchor.left >= 167 && anchor.left <= 173);

    const multi = computeMultiSelectToolbarAnchor({
      bounds: { x: 20, y: 200, width: 100, height: 100 },
      viewport: { x: 0, y: 0, zoom: 1 },
      canvasSize: { width: 280, height: 600 },
    });
    assert.ok(multi.left >= 127 && multi.left <= 153);
  });

  it('computes magnetic snap alignment and guide lines against sibling items', () => {
    const result = computeSnapAlignment(
      { x: 103, y: 250, width: 100, height: 80 },
      new Set(['moving']),
      [
        { id: 'moving', x: 103, y: 250, width: 100, height: 80 },
        { id: 'target', x: 100, y: 40, width: 100, height: 80 },
      ],
      1
    );
    assert.equal(result.snapDx, -3);
    assert.equal(result.snapDy, 0);
    assert.equal(result.guides.length, 1);
    assert.equal(result.guides[0].orientation, 'v');
    assert.equal(result.guides[0].pos, 100);
  });
});
