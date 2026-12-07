import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeDockVisibleCount,
  getDockAvailableWidth,
  partitionDockTools,
} from '../src/lib/whiteboardDock.ts';

const TWELVE_TOOLS = [0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2].map((group, idx) => ({
  id: `tool-${idx}`,
  group,
}));

const READONLY_TOOLS = [
  { id: 'select', group: 0 },
  { id: 'hand', group: 0 },
];

describe('whiteboardDock', () => {
  it('shows all 12 tools without overflow on wide viewports', () => {
    const { visible, overflow } = partitionDockTools(TWELVE_TOOLS, 1280, false);
    assert.equal(visible.length, 12);
    assert.equal(overflow.length, 0);
  });

  it('moves trailing tools into overflow between 840px and 875px so dock never collides with zoom pill', () => {
    const { visible, overflow } = partitionDockTools(TWELVE_TOOLS, 850, false);
    assert.ok(visible.length < 12, 'expected overflow before 876px');
    assert.ok(overflow.length > 0);
    assert.equal(visible.length + overflow.length, 12);
  });

  it('partitions cleanly in compact mode (<840px) without losing any tool', () => {
    const { visible, overflow } = partitionDockTools(TWELVE_TOOLS, 420, true);
    assert.ok(visible.length >= 4 && visible.length < 12);
    assert.equal(visible.length + overflow.length, 12);
    assert.deepEqual(
      [...visible, ...overflow].map((t) => t.id),
      TWELVE_TOOLS.map((t) => t.id)
    );
  });

  it('keeps at least 1 primary tool visible even on ultra-narrow panes', () => {
    const { visible, overflow } = partitionDockTools(TWELVE_TOOLS, 180, true);
    assert.equal(visible.length, 1);
    assert.equal(overflow.length, 11);
  });

  it('keeps read-only 2-tool dock completely visible even on narrow widths', () => {
    const { visible, overflow } = partitionDockTools(READONLY_TOOLS, 320, true);
    assert.equal(visible.length, 2);
    assert.equal(overflow.length, 0);
  });

  it('handles empty tool lists and non-finite widths safely', () => {
    assert.equal(computeDockVisibleCount([], 500), 0);
    assert.equal(getDockAvailableWidth(Number.NaN, true), 96);
    assert.equal(getDockAvailableWidth(Number.NaN, false), 240);
  });
});
