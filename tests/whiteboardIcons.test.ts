import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BUILT_IN_ICONS,
  getBuiltInIconById,
  ICON_COLOR_SWATCHES,
} from '../src/lib/whiteboardIcons.ts';

describe('whiteboardIcons', () => {
  it('contains unique icon IDs and names with valid lookup support', () => {
    assert.ok(BUILT_IN_ICONS.length >= 60);
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();

    for (const icon of BUILT_IN_ICONS) {
      assert.ok(!seenIds.has(icon.iconId), `Duplicate iconId: ${icon.iconId}`);
      assert.ok(!seenNames.has(icon.name), `Duplicate icon name: ${icon.name}`);
      assert.ok(icon.keywords.length > 0, `Missing keywords for ${icon.iconId}`);
      seenIds.add(icon.iconId);
      seenNames.add(icon.name);
    }

    assert.equal(getBuiltInIconById('lucide:rocket')?.name, 'rocket');
    assert.equal(getBuiltInIconById('ROCKET')?.iconId, 'lucide:rocket');
    assert.equal(getBuiltInIconById('unknown:icon'), null);
    assert.equal(getBuiltInIconById(null), null);
  });

  it('includes an auto theme color swatch plus hex presets', () => {
    assert.equal(ICON_COLOR_SWATCHES[0].id, 'auto');
    assert.equal(ICON_COLOR_SWATCHES[0].value, '');
    for (const swatch of ICON_COLOR_SWATCHES.slice(1)) {
      assert.match(swatch.value, /^#[0-9a-f]{6}$/i);
    }
  });
});
