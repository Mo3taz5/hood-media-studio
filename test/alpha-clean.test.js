import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanAlphaEdges } from '../src/editor/alpha-clean.js';

test('cleanAlphaEdges: chokes outermost boundary alpha ring', () => {
  const w = 6, h = 6;
  const data = new Uint8ClampedArray(w * h * 4);

  // Center 4x4 has alpha = 255, outer border has alpha = 0
  for (let y = 1; y <= 4; y++) {
    for (let x = 1; x <= 4; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 100;
      data[idx + 1] = 150;
      data[idx + 2] = 200;
      data[idx + 3] = 255;
    }
  }

  const img = { width: w, height: h, data };
  // Run choke = 1 without defringe or feather
  cleanAlphaEdges(img, { choke: 1, defringe: false, feather: 0 });

  // Border ring (1, 1) was adjacent to transparent (0, 0), so it should be choked (alpha = 0)
  assert.equal(img.data[(1 * w + 1) * 4 + 3], 0, 'Outer ring pixel must be choked to 0');
  // Core center (2, 2) and (3, 3) must remain opaque
  assert.equal(img.data[(2 * w + 2) * 4 + 3], 255, 'Inner core pixel must remain 255');
  assert.equal(img.data[(3 * w + 3) * 4 + 3], 255, 'Inner core pixel must remain 255');
});

test('cleanAlphaEdges: defringe copies interior opaque color onto fringe edge', () => {
  const w = 5, h = 5;
  const data = new Uint8ClampedArray(w * h * 4);

  // Solid deep blue interior at (2, 2)
  const centerIdx = (2 * w + 2) * 4;
  data[centerIdx] = 10;
  data[centerIdx + 1] = 20;
  data[centerIdx + 2] = 230; // Deep Blue
  data[centerIdx + 3] = 255; // Solid opaque

  // Edge pixel at (2, 1) with white background bleed: (240, 240, 240, 120)
  const edgeIdx = (2 * w + 1) * 4;
  data[edgeIdx] = 240;
  data[edgeIdx + 1] = 240;
  data[edgeIdx + 2] = 240; // White fringe
  data[edgeIdx + 3] = 120; // Semi-transparent

  const img = { width: w, height: h, data };
  // Run defringe without choke or feather
  cleanAlphaEdges(img, { choke: 0, defringe: true, feather: 0 });

  // The edge pixel RGB must now be replaced by the interior blue color
  assert.equal(img.data[edgeIdx], 10, 'Fringe R should be replaced by interior R');
  assert.equal(img.data[edgeIdx + 1], 20, 'Fringe G should be replaced by interior G');
  assert.equal(img.data[edgeIdx + 2], 230, 'Fringe B should be replaced by interior B');
  // Alpha should be preserved at 120
  assert.equal(img.data[edgeIdx + 3], 120, 'Fringe alpha should be preserved');
});

test('cleanAlphaEdges: edge feather smooths sharp alpha transitions', () => {
  const w = 6, h = 6;
  const data = new Uint8ClampedArray(w * h * 4);

  // Left half alpha = 255, right half alpha = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < 3; x++) {
      data[(y * w + x) * 4 + 3] = 255;
    }
  }

  const img = { width: w, height: h, data };
  cleanAlphaEdges(img, { choke: 0, defringe: false, feather: 1 });

  // Border between left and right (x = 2 and x = 3) should have smooth intermediate alpha
  const a2 = img.data[(2 * w + 2) * 4 + 3];
  const a3 = img.data[(2 * w + 3) * 4 + 3];
  assert.ok(a2 < 255 && a2 > 0, 'Border pixel should have feathered alpha');
  assert.ok(a3 > 0, 'Neighboring pixel should have received feathered alpha');
});
