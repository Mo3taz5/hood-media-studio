import test from 'node:test';
import assert from 'node:assert/strict';
import { getArabicEntityInfo, selectMaskIndex, COCO_ARABIC_MAP } from '../src/editor/ai.js';

test('getArabicEntityInfo translates COCO classes into Arabic and icons', () => {
  const person = getArabicEntityInfo('person');
  assert.equal(person.ar, 'شخص');
  assert.equal(person.icon, '👤');
  assert.equal(person.category, 'شخص');

  const car = getArabicEntityInfo('car');
  assert.equal(car.ar, 'سيارة');
  assert.equal(car.icon, '🚗');

  const unknown = getArabicEntityInfo('spaceship');
  assert.equal(unknown.ar, 'spaceship');
  assert.equal(unknown.icon, '📦');
});

test('COCO_ARABIC_MAP covers primary gaming, tech, vehicle, and person entities', () => {
  assert.ok(COCO_ARABIC_MAP.person);
  assert.ok(COCO_ARABIC_MAP.laptop);
  assert.ok(COCO_ARABIC_MAP['cell phone']);
  assert.ok(COCO_ARABIC_MAP.tv);
  assert.ok(COCO_ARABIC_MAP.cat);
});

test('selectMaskIndex: "whole" mode chooses largest area over deceiving high-score subpart', () => {
  const H = 20, W = 20, total = H * W;
  const numMasks = 3;
  const masksData = new Uint8Array(numMasks * total);

  // Mask 0 (Whole Person): 300 pixels, score 0.82
  for (let i = 0; i < 300; i++) masksData[i] = 1;

  // Mask 1 (Torso / Shirt): 150 pixels, score 0.88
  for (let i = total; i < total + 150; i++) masksData[i] = 1;

  // Mask 2 (Shirt Graphic/Drawing): 50 pixels, deceivingly highest score 0.96!
  for (let i = 2 * total; i < 2 * total + 50; i++) masksData[i] = 1;

  const scores = [0.82, 0.88, 0.96];

  // In auto mode, it picks index 2 (the drawing/subpart) because score is highest
  const autoBest = selectMaskIndex(masksData, numMasks, H, W, scores, 'auto');
  assert.equal(autoBest, 2);

  // In 'whole' mode, it correctly chooses index 0 (whole person including clothes and drawing)
  const wholeBest = selectMaskIndex(masksData, numMasks, H, W, scores, 'whole');
  assert.equal(wholeBest, 0);

  // In 'subpart' mode, it correctly chooses index 2 (drawing detail)
  const subBest = selectMaskIndex(masksData, numMasks, H, W, scores, 'subpart');
  assert.equal(subBest, 2);

  // In 'part' mode, it chooses the intermediate part (index 1)
  const partBest = selectMaskIndex(masksData, numMasks, H, W, scores, 'part');
  assert.equal(partBest, 1);
});

test('selectMaskIndex: handles single mask or flat scores gracefully', () => {
  const H = 10, W = 10, total = H * W;
  const masksData = new Uint8Array(total);
  for (let i = 0; i < 50; i++) masksData[i] = 1;
  const best = selectMaskIndex(masksData, 1, H, W, [0.9], 'whole');
  assert.equal(best, 0);
});

