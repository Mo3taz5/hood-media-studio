import test from 'node:test';
import assert from 'node:assert/strict';
import { COLOR_PRESETS, getVideoFilterString, drawVignette } from '../src/lib/video-fx.js';

test('COLOR_PRESETS contains standard gamer and media profiles', () => {
  assert.ok(COLOR_PRESETS.normal);
  assert.ok(COLOR_PRESETS.cyberpunk);
  assert.ok(COLOR_PRESETS.cinematic);
  assert.ok(COLOR_PRESETS.noir);
  assert.ok(COLOR_PRESETS.vibrant);
  assert.equal(COLOR_PRESETS.cyberpunk.sat, 140);
  assert.equal(COLOR_PRESETS.noir.sat, 20);
});

test('getVideoFilterString generates valid CSS filter strings', () => {
  assert.equal(getVideoFilterString({ bright: 100, contrast: 100, sat: 100 }), 'none');
  assert.equal(
    getVideoFilterString({ bright: 110, contrast: 120, sat: 90 }),
    'brightness(110%) contrast(120%) saturate(90%)'
  );
  assert.equal(
    getVideoFilterString({ bright: 100, contrast: 130, sat: 100 }),
    'contrast(130%)'
  );
});

test('drawVignette skips rendering when intensity is zero', () => {
  let called = false;
  const mockCtx = {
    createRadialGradient() { called = true; return { addColorStop() {} }; },
    save() {},
    restore() {},
    fillRect() {}
  };
  drawVignette(mockCtx, 0, 0, 1080, 1350, 0);
  assert.equal(called, false);

  drawVignette(mockCtx, 0, 0, 1080, 1350, 50);
  assert.equal(called, true);
});
