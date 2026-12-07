import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_SPINNER_ENTRY_LENGTH,
  remapSpinnerSelectedIndex,
  renameSpinnerEntry,
  sanitizeSpinnerEntry,
} from '../src/lib/whiteboardSpinner.ts';

describe('whiteboardSpinner', () => {
  it('trims and caps spinner entry labels', () => {
    assert.equal(sanitizeSpinnerEntry('  Team Alpha  '), 'Team Alpha');
    assert.equal(sanitizeSpinnerEntry('x'.repeat(100)).length, MAX_SPINNER_ENTRY_LENGTH);
  });

  it('renames target entries immutably and rejects empty, unchanged, or out-of-range edits', () => {
    const entries = ['Team A', 'Team B', 'Team C'];
    const renamed = renameSpinnerEntry(entries, 1, '  Squad Rocket  ');
    assert.deepEqual(renamed, ['Team A', 'Squad Rocket', 'Team C']);
    assert.deepEqual(entries, ['Team A', 'Team B', 'Team C']);

    assert.equal(renameSpinnerEntry(entries, 1, 'Team B'), null);
    assert.equal(renameSpinnerEntry(entries, 1, '   '), null);
    assert.equal(renameSpinnerEntry(entries, -1, 'Invalid'), null);
    assert.equal(renameSpinnerEntry(entries, 5, 'Invalid'), null);
  });

  it('remaps selected winner index accurately after drag reorder', () => {
    assert.equal(remapSpinnerSelectedIndex(null, 0, 2), null);
    assert.equal(remapSpinnerSelectedIndex(1, 1, 3), 3);
    assert.equal(remapSpinnerSelectedIndex(2, 0, 2), 1);
    assert.equal(remapSpinnerSelectedIndex(1, 3, 1), 2);
    assert.equal(remapSpinnerSelectedIndex(0, 2, 3), 0);
  });
});
