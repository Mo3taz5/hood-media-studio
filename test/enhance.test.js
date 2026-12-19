import test from 'node:test';
import assert from 'node:assert/strict';
import { autoEnhance } from '../src/editor/enhance.js';

test('Auto-Enhance: stretches low contrast image dynamic range', () => {
  const width = 10, height = 10;
  const data = new Uint8ClampedArray(width * height * 4);

  // Fill with low-contrast gray (values between 100 and 150)
  for (let i = 0; i < width * height; i++) {
    const val = 100 + (i % 51);
    data[i * 4] = val;
    data[i * 4 + 1] = val;
    data[i * 4 + 2] = val;
    data[i * 4 + 3] = 255;
  }

  const imgData = { width, height, data };
  const enhanced = autoEnhance(imgData);

  // Min value should now be close to 0, and max value close to 255
  let min = 255, max = 0;
  for (let i = 0; i < width * height; i++) {
    min = Math.min(min, enhanced.data[i * 4]);
    max = Math.max(max, enhanced.data[i * 4]);
  }

  assert.ok(min <= 30, `Expected min to stretch down towards 0, got ${min}`);
  assert.ok(max >= 225, `Expected max to stretch up towards 255, got ${max}`);
});

test('Auto-Enhance: handles empty or flat images gracefully', () => {
  const res = autoEnhance({ width: 0, height: 0, data: new Uint8ClampedArray(0) });
  assert.equal(res.width, 0);
});
