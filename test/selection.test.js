import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSelectionMask,
  rasterizeRect,
  rasterizeEllipse,
  rasterizePolygon,
  magicWandFill,
  combineMasks,
  invertMask,
  getMaskBounds,
  featherMask,
  extractBoundarySegments
} from '../src/editor/selection.js';

test('rasterizeRect: accurately fills rectangular area', () => {
  const w = 10, h = 10;
  const mask = rasterizeRect(w, h, { x0: 2, y0: 2, x1: 5, y1: 5 });

  assert.equal(mask.length, 100);
  assert.equal(mask[2 * 10 + 2], 255);
  assert.equal(mask[5 * 10 + 5], 255);
  assert.equal(mask[0], 0);
  assert.equal(mask[9 * 10 + 9], 0);

  const bounds = getMaskBounds(mask, w, h);
  assert.deepEqual(bounds, { x0: 2, y0: 2, x1: 5, y1: 5, w: 4, h: 4 });
});

test('rasterizeEllipse: accurately fills elliptical area', () => {
  const w = 20, h = 20;
  const mask = rasterizeEllipse(w, h, { x0: 5, y0: 5, x1: 15, y1: 15 });

  // Center (10, 10) must be inside
  assert.equal(mask[10 * 20 + 10], 255);
  // Corners of bounding box (5, 5) must be outside
  assert.equal(mask[5 * 20 + 5], 0);
  assert.equal(mask[15 * 20 + 15], 0);
});

test('rasterizePolygon: fills triangle properly via scanline ray-casting', () => {
  const w = 20, h = 20;
  const tri = [
    { x: 10, y: 2 },
    { x: 2, y: 18 },
    { x: 18, y: 18 }
  ];
  const mask = rasterizePolygon(w, h, tri);

  // Center point (10, 12) must be inside
  assert.equal(mask[12 * 20 + 10], 255);
  // Outside points (0, 0) and (19, 0) must be 0
  assert.equal(mask[0], 0);
  assert.equal(mask[19], 0);
});

test('magicWandFill: contiguous flood fill within color tolerance', () => {
  const w = 6, h = 6;
  const data = new Uint8ClampedArray(w * h * 4);

  // Fill image with dark blue
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 10;
    data[i * 4 + 1] = 10;
    data[i * 4 + 2] = 200;
    data[i * 4 + 3] = 255;
  }

  // Draw a bright red patch in center (2, 2) to (3, 3)
  for (let y = 2; y <= 3; y++) {
    for (let x = 2; x <= 3; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 240;
      data[idx + 1] = 20;
      data[idx + 2] = 20;
      data[idx + 3] = 255;
    }
  }

  const imgData = { width: w, height: h, data };

  // Click inside red patch
  const redMask = magicWandFill(imgData, 2, 2, { tolerance: 30, contiguous: true });
  assert.equal(redMask[2 * w + 2], 255);
  assert.equal(redMask[3 * w + 3], 255);
  // Outside blue area should be 0
  assert.equal(redMask[0], 0);
  assert.equal(redMask[5 * w + 5], 0);

  // Click outside in blue area
  const blueMask = magicWandFill(imgData, 0, 0, { tolerance: 30, contiguous: true });
  assert.equal(blueMask[0], 255);
  assert.equal(blueMask[2 * w + 2], 0);
});

test('magicWandFill: non-contiguous selects all similar color pixels globally', () => {
  const w = 4, h = 4;
  const data = new Uint8ClampedArray(w * h * 4);

  // Disconnected green pixels at (0,0) and (3,3)
  data[0] = 0; data[1] = 255; data[2] = 0; data[3] = 255;
  const last = (3 * 4 + 3) * 4;
  data[last] = 0; data[last + 1] = 255; data[last + 2] = 0; data[last + 3] = 255;

  const imgData = { width: w, height: h, data };
  const mask = magicWandFill(imgData, 0, 0, { tolerance: 20, contiguous: false });

  assert.equal(mask[0], 255);
  assert.equal(mask[3 * 4 + 3], 255);
  assert.equal(mask[1], 0);
});

test('combineMasks: supports new, add, subtract, and intersect', () => {
  const w = 4, h = 4;
  const m1 = rasterizeRect(w, h, { x0: 0, y0: 0, x1: 1, y1: 1 }); // top-left 2x2
  const m2 = rasterizeRect(w, h, { x0: 1, y0: 1, x1: 2, y1: 2 }); // center 2x2

  // Add (Union)
  const union = combineMasks(new Uint8Array(m1), m2, 'add');
  assert.equal(union[0], 255); // in m1
  assert.equal(union[1 * 4 + 1], 255); // in both
  assert.equal(union[2 * 4 + 2], 255); // in m2
  assert.equal(union[3 * 4 + 3], 0);

  // Subtract (Difference)
  const diff = combineMasks(new Uint8Array(m1), m2, 'subtract');
  assert.equal(diff[0], 255); // (0,0) only in m1
  assert.equal(diff[1 * 4 + 1], 0); // (1,1) subtracted!

  // Intersect
  const inter = combineMasks(new Uint8Array(m1), m2, 'intersect');
  assert.equal(inter[0], 0); // only in m1
  assert.equal(inter[1 * 4 + 1], 255); // overlap!
});

test('invertMask & featherMask & extractBoundarySegments', () => {
  const w = 6, h = 6;
  const rect = rasterizeRect(w, h, { x0: 1, y0: 1, x1: 3, y1: 3 });

  // Boundary segments
  const segs = extractBoundarySegments(rect, w, h);
  assert.ok(segs.length > 0);

  // Invert
  const inv = invertMask(new Uint8Array(rect));
  assert.equal(inv[0], 255);
  assert.equal(inv[1 * 6 + 1], 0);

  // Feathering
  const feathered = featherMask(rect, w, h, 1);
  assert.equal(feathered.length, 36);
  // Boundary neighbor (0, 1) should now have smooth value > 0
  assert.ok(feathered[1] > 0);
});

test('rasterizeRect and rasterizeEllipse: supports positional arguments fallback', () => {
  const w = 10, h = 10;
  const mRect = rasterizeRect(w, h, 2, 2, 5, 5);
  assert.equal(mRect[2 * 10 + 2], 255);
  assert.equal(mRect[5 * 10 + 5], 255);
  assert.equal(mRect[0], 0);

  const mEllipse = rasterizeEllipse(20, 20, 5, 5, 15, 15);
  assert.equal(mEllipse[10 * 20 + 10], 255);
  assert.equal(mEllipse[5 * 20 + 5], 0);
});

test('magicWandFill: supports numeric tolerance and boolean contiguous positional arguments', () => {
  const w = 4, h = 4;
  const data = new Uint8ClampedArray(w * h * 4);
  data[0] = 0; data[1] = 255; data[2] = 0; data[3] = 255;
  const last = (3 * 4 + 3) * 4;
  data[last] = 0; data[last + 1] = 255; data[last + 2] = 0; data[last + 3] = 255;

  const imgData = { width: w, height: h, data };
  const mask = magicWandFill(imgData, 0, 0, 20, false);
  assert.equal(mask[0], 255);
  assert.equal(mask[3 * 4 + 3], 255);
  assert.equal(mask[1], 0);
});
