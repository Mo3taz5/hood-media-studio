import test from 'node:test';
import assert from 'node:assert/strict';
import { applyLayerFilters } from '../src/editor/effects.js';

test('applyLayerFilters returns none when all values are defaults', () => {
  const layer = { bright: 100, contrast: 100, saturate: 100, blur: 0, invert: false, grayscale: false, sepia: false };
  assert.equal(applyLayerFilters(null, layer), 'none');
});

test('applyLayerFilters builds full CSS filter stack for layer effects', () => {
  const layer = {
    bright: 120,
    contrast: 110,
    saturate: 130,
    blur: 4,
    invert: true,
    grayscale: false,
    sepia: true
  };
  const result = applyLayerFilters(null, layer);
  assert.ok(result.includes('brightness(120%)'));
  assert.ok(result.includes('contrast(110%)'));
  assert.ok(result.includes('saturate(130%)'));
  assert.ok(result.includes('blur(4px)'));
  assert.ok(result.includes('invert(100%)'));
  assert.ok(result.includes('sepia(100%)'));
});
