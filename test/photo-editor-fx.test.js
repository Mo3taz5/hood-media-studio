import test from 'node:test';
import assert from 'node:assert/strict';
import { removeChromaBackground } from '../src/editor/chroma.js';
import { cleanAlphaEdges } from '../src/editor/alpha-clean.js';
import {
  rasterizeRect,
  expandMask,
  contractMask,
  smoothMask,
  fillMaskHoles
} from '../src/editor/selection.js';
import { rankCharactersByProminence, findHeroCharacter } from '../src/editor/ai.js';

test('E2E Chroma Pipeline: green screen removal + edge choke and defringe', () => {
  const w = 16, h = 16;
  const data = new Uint8ClampedArray(w * h * 4);

  // Background: Solid chroma green (0, 255, 0, 255)
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 0;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 0;
    data[i * 4 + 3] = 255;
  }

  // Foreground: 8x8 central character with deep orange armor: (240, 100, 20, 255)
  for (let y = 4; y <= 11; y++) {
    for (let x = 4; x <= 11; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 240;
      data[idx + 1] = 100;
      data[idx + 2] = 20;
      data[idx + 3] = 255;
    }
  }

  // Add slight green spill on outer rim of character at (4, 4)
  data[(4 * w + 4) * 4 + 1] = 180; // spilled green

  const img = { width: w, height: h, data };

  // Step 1: 0ms Instant Chroma Key
  removeChromaBackground(img, { mode: 'green', tolerance: 30, spillSuppression: true });

  // Outer green background should be 0 alpha
  assert.equal(img.data[3], 0);

  // Step 2: Edge Cleanup (Choke + Defringe + Feather)
  cleanAlphaEdges(img, { choke: 1, defringe: true, feather: 1 });

  // Character interior (7, 7) and (8, 8) should remain solid opaque
  assert.ok(img.data[(7 * w + 7) * 4 + 3] > 200, 'Core character alpha should remain opaque');
  assert.equal(img.data[(7 * w + 7) * 4], 240); // Preserved armor color
});

test('Selection Refine Pipeline: noisy mask -> fill holes -> smooth -> expand', () => {
  const w = 12, h = 12;
  // Create 8x8 character body
  const mask = rasterizeRect(w, h, { x0: 2, y0: 2, x1: 9, y1: 9 });

  // Add hollow gap inside (e.g. between arm and waist)
  mask[5 * w + 5] = 0;
  mask[5 * w + 6] = 0;
  assert.equal(mask[5 * w + 5], 0);

  // Add 1px jagged noise notch on contour
  mask[2 * w + 5] = 0;

  // 1. Fill holes
  const filled = fillMaskHoles(mask, w, h);
  assert.equal(filled[5 * w + 5], 255, 'Internal gap must be filled');
  assert.equal(filled[5 * w + 6], 255, 'Internal gap must be filled');

  // 2. Smooth
  const smoothed = smoothMask(filled, w, h, 1);
  assert.equal(smoothed[2 * w + 5], 255, 'Contour notch should be smoothed');

  // 3. Expand
  const expanded = expandMask(smoothed, w, h, 1);
  assert.equal(expanded[1 * w + 5], 255, 'Expanded mask should reach outer boundary');
  // Far background should still be 0
  assert.equal(expanded[0], 0);

  // 4. Contract
  const contracted = contractMask(expanded, w, h, 1);
  assert.equal(contracted[1 * w + 5], 0, 'Contracted mask should shrink back');
});

test('Hero Detection: selects central character among multiple detected personas', () => {
  const canvasW = 1920, canvasH = 1080;
  const detections = [
    // NPC 1: on left border
    { id: 1, label: 'person', score: 85, box: [50, 300, 350, 900], w: 300, h: 600 },
    // NPC 2: on right border
    { id: 2, label: 'person', score: 88, box: [1500, 300, 1800, 900], w: 300, h: 600 },
    // Protagonist Hero: in center stage with dominant area
    { id: 3, label: 'person', score: 92, box: [660, 150, 1260, 1000], w: 600, h: 850 }
  ];

  const ranked = rankCharactersByProminence(detections, canvasW, canvasH);
  assert.equal(ranked.length, 3);
  assert.equal(ranked[0].id, 3, 'Center stage protagonist must be ranked Hero #1');
  assert.equal(ranked[0].isHero, true);

  const hero = findHeroCharacter(detections, canvasW, canvasH);
  assert.equal(hero.id, 3);
});
