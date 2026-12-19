import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHexColor, removeChromaBackground } from '../src/editor/chroma.js';

test('parseHexColor: parses 3-char and 6-char hex correctly', () => {
  assert.deepEqual(parseHexColor('#00ff00'), { r: 0, g: 255, b: 0 });
  assert.deepEqual(parseHexColor('#0f0'), { r: 0, g: 255, b: 0 });
  assert.deepEqual(parseHexColor('ff0000'), { r: 255, g: 0, b: 0 });
  assert.deepEqual(parseHexColor('#0000ff'), { r: 0, g: 0, b: 255 });
});

test('removeChromaBackground: green screen removal with spill suppression', () => {
  const w = 4, h = 4;
  const data = new Uint8ClampedArray(w * h * 4);

  // Background: bright solid green (0, 255, 0, 255)
  for (let i = 0; i < 8; i++) {
    data[i * 4] = 0;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 0;
    data[i * 4 + 3] = 255;
  }

  // Foreground: red character with a bit of green spill on edge: (200, 100, 50, 255)
  for (let i = 8; i < 16; i++) {
    data[i * 4] = 200;
    data[i * 4 + 1] = 100;
    data[i * 4 + 2] = 50;
    data[i * 4 + 3] = 255;
  }

  const img = { width: w, height: h, data };
  removeChromaBackground(img, { mode: 'green', tolerance: 30, spillSuppression: true });

  // Green background pixels must have alpha 0
  assert.equal(img.data[3], 0, 'Green background pixel alpha must be 0');
  assert.equal(img.data[7 * 4 + 3], 0);

  // Red foreground pixels must retain alpha > 0
  assert.ok(img.data[8 * 4 + 3] > 200, 'Foreground character alpha must be preserved');
  assert.equal(img.data[8 * 4], 200);
});

test('removeChromaBackground: white studio background removal', () => {
  const w = 4, h = 4;
  const data = new Uint8ClampedArray(w * h * 4);

  // Pure white studio backdrop: (255, 255, 255, 255)
  for (let i = 0; i < 8; i++) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }

  // Dark character: (30, 30, 40, 255)
  for (let i = 8; i < 16; i++) {
    data[i * 4] = 30;
    data[i * 4 + 1] = 30;
    data[i * 4 + 2] = 40;
    data[i * 4 + 3] = 255;
  }

  const img = { width: w, height: h, data };
  removeChromaBackground(img, { mode: 'white', tolerance: 30 });

  assert.equal(img.data[3], 0, 'White background must become transparent');
  assert.ok(img.data[8 * 4 + 3] > 200, 'Dark character must remain opaque');
});

test('removeChromaBackground: black background removal', () => {
  const w = 4, h = 4;
  const data = new Uint8ClampedArray(w * h * 4);

  // Black backdrop: (5, 5, 5, 255)
  for (let i = 0; i < 8; i++) {
    data[i * 4] = 5;
    data[i * 4 + 1] = 5;
    data[i * 4 + 2] = 5;
    data[i * 4 + 3] = 255;
  }

  // Bright subject: (220, 180, 40, 255)
  for (let i = 8; i < 16; i++) {
    data[i * 4] = 220;
    data[i * 4 + 1] = 180;
    data[i * 4 + 2] = 40;
    data[i * 4 + 3] = 255;
  }

  const img = { width: w, height: h, data };
  removeChromaBackground(img, { mode: 'black', tolerance: 20 });

  assert.equal(img.data[3], 0, 'Black background must become transparent');
  assert.ok(img.data[8 * 4 + 3] > 200, 'Bright subject must remain opaque');
});

test('removeChromaBackground: custom hex color keying', () => {
  const w = 4, h = 4;
  const data = new Uint8ClampedArray(w * h * 4);

  // Magenta backdrop: (255, 0, 255, 255)
  for (let i = 0; i < 8; i++) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 0;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }

  // Cyan subject: (0, 255, 255, 255)
  for (let i = 8; i < 16; i++) {
    data[i * 4] = 0;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }

  const img = { width: w, height: h, data };
  removeChromaBackground(img, { mode: 'custom', color: '#ff00ff', tolerance: 25 });

  assert.equal(img.data[3], 0, 'Magenta backdrop must become transparent');
  assert.ok(img.data[8 * 4 + 3] > 200, 'Cyan subject must remain opaque');
});
