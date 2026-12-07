import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getIconifySvgUrl,
  isMulticolorIconifyId,
  sanitizeHttpUrl,
  sanitizeIconifyIconId,
  sanitizeImageUrl,
  sanitizeYouTubeVideoId,
} from '../src/lib/safeUrl.ts';

describe('safeUrl', () => {
  it('accepts valid http(s) URLs and rejects unsafe schemes', () => {
    assert.equal(sanitizeHttpUrl('https://example.com/path'), 'https://example.com/path');
    assert.equal(sanitizeHttpUrl('http://localhost:3000'), 'http://localhost:3000/');
    assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeHttpUrl('not a url'), null);
  });

  it('allows bounded raster data URLs for images while rejecting SVG or oversized data URLs', () => {
    const tinyPng = 'data:image/png;base64,iVBORw0KGgo=';
    assert.equal(sanitizeImageUrl(tinyPng), tinyPng);
    assert.equal(sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), null);
    assert.equal(sanitizeImageUrl(`data:image/png;base64,${'A'.repeat(260_000)}`), null);
  });

  it('validates YouTube video IDs strictly', () => {
    assert.equal(sanitizeYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(sanitizeYouTubeVideoId('short'), null);
    assert.equal(sanitizeYouTubeVideoId('dQw4w9WgXcQ&t=1'), null);
  });

  it('tints monochrome Iconify icons with valid hex colors and leaves multicolor icons untouched', () => {
    assert.equal(sanitizeIconifyIconId('Lucide:Rocket'), 'lucide:rocket');
    assert.equal(sanitizeIconifyIconId('../etc/passwd'), null);

    assert.equal(isMulticolorIconifyId('twemoji:rocket'), true);
    assert.equal(isMulticolorIconifyId('mdi:rocket'), false);

    assert.equal(
      getIconifySvgUrl('mdi:rocket', '#f1f5f9'),
      'https://api.iconify.design/mdi/rocket.svg?color=%23f1f5f9'
    );
    assert.equal(
      getIconifySvgUrl('twemoji:rocket', '#f1f5f9'),
      'https://api.iconify.design/twemoji/rocket.svg'
    );
    assert.equal(
      getIconifySvgUrl('mdi:rocket', 'not-a-color'),
      'https://api.iconify.design/mdi/rocket.svg'
    );
  });
});
