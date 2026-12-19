import test from 'node:test';
import assert from 'node:assert/strict';
import { inpaintTelea } from '../src/editor/inpaint.js';

test('Telea inpainting: fills masked hole with surrounding colors', () => {
  const width = 10, height = 10;
  const data = new Uint8ClampedArray(width * height * 4);
  const mask = new Uint8ClampedArray(width * height * 4);

  // Fill image with blue (0, 0, 255)
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 0;
    data[i * 4 + 1] = 0;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }

  // Corrupt center 2x2 pixels with red (255, 0, 0) and mark in mask
  const hole = [
    4 * width + 4,
    4 * width + 5,
    5 * width + 4,
    5 * width + 5,
  ];

  for (const idx of hole) {
    data[idx * 4] = 255;
    data[idx * 4 + 1] = 0;
    data[idx * 4 + 2] = 0;
    mask[idx * 4] = 255; // mark mask
  }

  const imgData = { width, height, data };
  const maskData = { width, height, data: mask };

  const result = inpaintTelea(imgData, maskData, 3);

  // After inpainting, center pixels should be blended towards blue (R < 100, B > 180)
  for (const idx of hole) {
    assert.ok(result.data[idx * 4] < 80, `Red channel should be minimized, got ${result.data[idx * 4]}`);
    assert.ok(result.data[idx * 4 + 2] > 180, `Blue channel should dominate, got ${result.data[idx * 4 + 2]}`);
  }
});

test('Telea inpainting: handles edge cases gracefully (no mask or full mask)', () => {
  const width = 4, height = 4;
  const data = new Uint8ClampedArray(width * height * 4);
  const emptyMask = new Uint8ClampedArray(width * height * 4);

  const res1 = inpaintTelea({ width, height, data }, { width, height, data: emptyMask });
  assert.equal(res1.width, 4);

  const fullMask = new Uint8ClampedArray(width * height * 4);
  fullMask.fill(255);
  const res2 = inpaintTelea({ width, height, data }, { width, height, data: fullMask });
  assert.equal(res2.width, 4);
});
