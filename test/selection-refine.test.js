import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rasterizeRect,
  expandMask,
  contractMask,
  smoothMask,
  fillMaskHoles
} from '../src/editor/selection.js';

test('expandMask: dilates selection outward by specified pixels', () => {
  const w = 10, h = 10;
  // 2x2 square in center: x in [4..5], y in [4..5]
  const mask = rasterizeRect(w, h, { x0: 4, y0: 4, x1: 5, y1: 5 });

  assert.equal(mask[4 * w + 4], 255);
  assert.equal(mask[3 * w + 4], 0);

  // Expand by 1 pixel
  const expanded = expandMask(mask, w, h, 1);

  // Directly adjacent neighbors should now be selected
  assert.equal(expanded[3 * w + 4], 255, 'Top neighbor should be selected');
  assert.equal(expanded[6 * w + 4], 255, 'Bottom neighbor should be selected');
  assert.equal(expanded[4 * w + 3], 255, 'Left neighbor should be selected');
  assert.equal(expanded[4 * w + 6], 255, 'Right neighbor should be selected');

  // Outer corners beyond radius should still be 0
  assert.equal(expanded[0], 0);
  assert.equal(expanded[9 * w + 9], 0);

  // Calling with 0 pixels should return identical copy
  const noop = expandMask(mask, w, h, 0);
  assert.deepEqual(noop, mask);
});

test('contractMask: erodes selection inward from unselected boundaries', () => {
  const w = 10, h = 10;
  // 6x6 square: x in [2..7], y in [2..7]
  const mask = rasterizeRect(w, h, { x0: 2, y0: 2, x1: 7, y1: 7 });

  // Border pixel (2, 2) and center pixel (4, 4) are selected
  assert.equal(mask[2 * w + 2], 255);
  assert.equal(mask[4 * w + 4], 255);

  // Contract by 1 pixel
  const contracted = contractMask(mask, w, h, 1);

  // Outer boundary (2, 2) must now be eroded (0)
  assert.equal(contracted[2 * w + 2], 0, 'Outer boundary should be eroded');
  assert.equal(contracted[2 * w + 4], 0, 'Outer boundary should be eroded');
  assert.equal(contracted[7 * w + 7], 0, 'Outer boundary should be eroded');

  // Center (4, 4) and (5, 5) must remain selected (255)
  assert.equal(contracted[4 * w + 4], 255, 'Inner core should remain selected');
  assert.equal(contracted[5 * w + 5], 255, 'Inner core should remain selected');
});

test('smoothMask: cleans jagged artifacts and closes micro gaps', () => {
  const w = 8, h = 8;
  const mask = rasterizeRect(w, h, { x0: 2, y0: 2, x1: 5, y1: 5 });

  // Intentionally add a 1-pixel notch/cut in the center-left: (2, 3) = 0
  mask[3 * w + 2] = 0;
  assert.equal(mask[3 * w + 2], 0);

  // Smooth mask with radius 1
  const smoothed = smoothMask(mask, w, h, 1);

  // The 1px crack should be closed/smoothed
  assert.equal(smoothed[3 * w + 2], 255, 'Micro notch should be bridged/closed');
  // Outside far corner must still be 0
  assert.equal(smoothed[0], 0);
});

test('fillMaskHoles: fills enclosed cavities without affecting outer background', () => {
  const w = 10, h = 10;
  // Create an 8x8 outer square from (1, 1) to (8, 8)
  const mask = rasterizeRect(w, h, { x0: 1, y0: 1, x1: 8, y1: 8 });

  // Carve out a 2x2 hollow cavity inside at (4,4) to (5,5)
  mask[4 * w + 4] = 0;
  mask[4 * w + 5] = 0;
  mask[5 * w + 4] = 0;
  mask[5 * w + 5] = 0;

  // External background: (0, 0) is 0
  assert.equal(mask[0], 0);
  // Internal hole: (4, 4) is 0
  assert.equal(mask[4 * w + 4], 0);

  // Run fillMaskHoles
  const filled = fillMaskHoles(mask, w, h);

  // The internal cavity must now be 255 (filled)
  assert.equal(filled[4 * w + 4], 255, 'Hole pixel (4, 4) must be filled');
  assert.equal(filled[4 * w + 5], 255, 'Hole pixel (4, 5) must be filled');
  assert.equal(filled[5 * w + 4], 255, 'Hole pixel (5, 4) must be filled');
  assert.equal(filled[5 * w + 5], 255, 'Hole pixel (5, 5) must be filled');

  // Outer border background must remain 0!
  assert.equal(filled[0], 0, 'Outer top-left background must remain 0');
  assert.equal(filled[9 * w + 9], 0, 'Outer bottom-right background must remain 0');
  assert.equal(filled[0 * w + 5], 0, 'Outer top border background must remain 0');
});
