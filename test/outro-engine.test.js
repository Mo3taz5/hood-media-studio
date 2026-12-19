import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OUTRO_EFFECTS,
  OUTRO_TRANSITIONS,
  createDefaultOutroConfig,
  clampOutroDuration,
  computeOutroExportDuration,
  isOutroActiveAtTime,
  getOutroProgressAtTime,
  computeAspectFit,
  computeAspectCover,
  renderOutroFrame,
  serializeOutroConfig,
  deserializeOutroConfig
} from '../src/lib/outro-engine.js';

test('Outro Engine: OUTRO_EFFECTS and OUTRO_TRANSITIONS catalog', () => {
  assert.ok(OUTRO_EFFECTS['zoom-glow']);
  assert.ok(OUTRO_EFFECTS['cinematic-drift']);
  assert.ok(OUTRO_EFFECTS['blur-fade']);
  assert.ok(OUTRO_EFFECTS['glitch-burst']);
  assert.ok(OUTRO_EFFECTS['pulse-zoom']);

  assert.ok(OUTRO_TRANSITIONS['crossfade']);
  assert.ok(OUTRO_TRANSITIONS['dip-black']);
  assert.ok(OUTRO_TRANSITIONS['cut']);
});

test('Outro Engine: createDefaultOutroConfig produces pristine default state', () => {
  const config = createDefaultOutroConfig();
  assert.equal(config.enabled, false);
  assert.equal(config.image, null);
  assert.equal(config.imageDataUrl, '');
  assert.equal(config.duration, 2.5);
  assert.equal(config.effect, 'zoom-glow');
  assert.equal(config.transition, 'crossfade');
});

test('Outro Engine: clampOutroDuration clamps within safe range (0.5s to 10.0s)', () => {
  assert.equal(clampOutroDuration(2.5), 2.5);
  assert.equal(clampOutroDuration(0.1), 0.5);
  assert.equal(clampOutroDuration(15.0), 10.0);
  assert.equal(clampOutroDuration('3.42'), 3.4);
  assert.equal(clampOutroDuration(null), 2.5);
  assert.equal(clampOutroDuration(undefined), 2.5);
  assert.equal(clampOutroDuration('invalid'), 2.5);
});

test('Outro Engine: computeOutroExportDuration only adds duration when enabled and image present', () => {
  const mockImage = { width: 1080, height: 1080 };

  // Disabled outro
  assert.equal(computeOutroExportDuration(10.0, { enabled: false, image: mockImage, duration: 3.0 }), 10.0);

  // Enabled but no image
  assert.equal(computeOutroExportDuration(10.0, { enabled: true, image: null, imageDataUrl: '', duration: 3.0 }), 10.0);

  // Enabled with image element
  assert.equal(computeOutroExportDuration(12.5, { enabled: true, image: mockImage, duration: 3.0 }), 15.5);

  // Enabled with imageDataUrl
  assert.equal(computeOutroExportDuration(8.0, { enabled: true, image: null, imageDataUrl: 'data:image/png;base64,...', duration: 2.0 }), 10.0);
});

test('Outro Engine: isOutroActiveAtTime accurately identifies outro time boundaries', () => {
  const cfg = { enabled: true, image: { width: 100, height: 100 }, duration: 3.0 };
  const mainDur = 10.0; // total 13.0s

  assert.equal(isOutroActiveAtTime(5.0, mainDur, cfg), false);
  assert.equal(isOutroActiveAtTime(9.9, mainDur, cfg), false);
  assert.equal(isOutroActiveAtTime(10.0, mainDur, cfg), true);
  assert.equal(isOutroActiveAtTime(11.5, mainDur, cfg), true);
  assert.equal(isOutroActiveAtTime(13.0, mainDur, cfg), true);
  assert.equal(isOutroActiveAtTime(13.2, mainDur, cfg), false);

  // When disabled
  assert.equal(isOutroActiveAtTime(11.0, mainDur, { ...cfg, enabled: false }), false);
});

test('Outro Engine: getOutroProgressAtTime maps time linearly to [0.0, 1.0]', () => {
  const mainDur = 10.0;
  const outroDur = 4.0;

  assert.equal(getOutroProgressAtTime(8.0, mainDur, outroDur), 0.0);
  assert.equal(getOutroProgressAtTime(10.0, mainDur, outroDur), 0.0);
  assert.equal(getOutroProgressAtTime(12.0, mainDur, outroDur), 0.5);
  assert.equal(getOutroProgressAtTime(14.0, mainDur, outroDur), 1.0);
  assert.equal(getOutroProgressAtTime(16.0, mainDur, outroDur), 1.0);
});

test('Outro Engine: computeAspectFit and computeAspectCover calculate proper dimensions', () => {
  // Fit 1920x1080 into 1080x1920 (vertical canvas)
  const fit = computeAspectFit(1920, 1080, 900, 1500);
  assert.equal(fit.w, 900);
  assert.equal(fit.h, Math.round(1080 * (900 / 1920)));

  // Cover 1080x1080 into 1080x1920
  const cover = computeAspectCover(1080, 1080, 1080, 1920);
  assert.equal(cover.h, 1920);
  assert.equal(cover.w, 1920);
});

test('Outro Engine: renderOutroFrame executes cleanly across all 5 effects and transitions', () => {
  const recordedCalls = [];
  const mockCtx = {
    save: () => recordedCalls.push('save'),
    restore: () => recordedCalls.push('restore'),
    translate: () => recordedCalls.push('translate'),
    scale: () => recordedCalls.push('scale'),
    rotate: () => recordedCalls.push('rotate'),
    drawImage: () => recordedCalls.push('drawImage'),
    fillRect: () => recordedCalls.push('fillRect'),
    createRadialGradient: () => ({
      addColorStop: () => {}
    }),
    createLinearGradient: () => ({
      addColorStop: () => {}
    }),
    set fillStyle(val) {},
    set globalAlpha(val) {},
    set filter(val) {},
    set shadowColor(val) {},
    set shadowBlur(val) {},
    set globalCompositeOperation(val) {}
  };

  const mockImg = { width: 800, height: 800 };
  const effects = ['zoom-glow', 'cinematic-drift', 'blur-fade', 'glitch-burst', 'pulse-zoom'];
  const transitions = ['crossfade', 'dip-black', 'cut'];

  for (const eff of effects) {
    for (const trans of transitions) {
      renderOutroFrame(mockCtx, 1080, 1920, mockImg, 0.5, eff, {
        transition: trans,
        duration: 3.0,
        transitionDuration: 0.5,
        bgStyle: 'blur'
      });
      assert.ok(recordedCalls.includes('drawImage'));
      assert.ok(recordedCalls.includes('save'));
      assert.ok(recordedCalls.includes('restore'));
    }
  }
});

test('Outro Engine: serializeOutroConfig and deserializeOutroConfig roundtrip safely', () => {
  const orig = {
    enabled: true,
    image: { width: 500, height: 500 }, // shouldn't serialize DOM objects
    imageDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
    duration: 3.5,
    effect: 'glitch-burst',
    transition: 'dip-black',
    transitionDuration: 0.6,
    bgStyle: 'black'
  };

  const serialized = serializeOutroConfig(orig);
  assert.equal(serialized.enabled, true);
  assert.equal(serialized.image, undefined);
  assert.equal(serialized.imageDataUrl, orig.imageDataUrl);
  assert.equal(serialized.duration, 3.5);
  assert.equal(serialized.effect, 'glitch-burst');
  assert.equal(serialized.transition, 'dip-black');
  assert.equal(serialized.bgStyle, 'black');

  const deserialized = deserializeOutroConfig(serialized);
  assert.equal(deserialized.enabled, true);
  assert.equal(deserialized.image, null);
  assert.equal(deserialized.imageDataUrl, orig.imageDataUrl);
  assert.equal(deserialized.duration, 3.5);
  assert.equal(deserialized.effect, 'glitch-burst');
  assert.equal(deserialized.transition, 'dip-black');
  assert.equal(deserialized.bgStyle, 'black');
});

test('Outro Engine: renderOutroFrame gracefully handles null, undefined, or missing image safely', () => {
  const recorded = [];
  const mockCtx = {
    save: () => recorded.push('save'),
    restore: () => recorded.push('restore'),
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    drawImage: () => recorded.push('drawImage'),
    fillRect: () => recorded.push('fillRect'),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    set fillStyle(val) {},
    set globalAlpha(val) {}
  };

  // Null context
  assert.doesNotThrow(() => renderOutroFrame(null, 1080, 1920, null, 0.5));

  // Null image
  assert.doesNotThrow(() => renderOutroFrame(mockCtx, 1080, 1920, null, 0.5, 'zoom-glow'));
  assert.ok(recorded.includes('fillRect'));
  assert.equal(recorded.includes('drawImage'), false);

  // Image with 0 width/height
  assert.doesNotThrow(() => renderOutroFrame(mockCtx, 1080, 1920, { width: 0, height: 0 }, 0.5, 'zoom-glow'));
});

test('Outro Engine: serialization sanitizes invalid effects, transitions, and duration bounds', () => {
  const bad = {
    enabled: 'true',
    duration: -99,
    effect: 'invalid-effect-name',
    transition: 'unsupported-transition',
    transitionDuration: 'bad',
    bgStyle: 'neon-space'
  };

  const s = serializeOutroConfig(bad);
  assert.equal(s.enabled, true);
  assert.equal(s.duration, 0.5); // clamped minimum
  assert.equal(s.effect, 'zoom-glow'); // fallback
  assert.equal(s.transition, 'crossfade'); // fallback
  assert.equal(s.transitionDuration, 0.45); // fallback
  assert.equal(s.bgStyle, 'blur'); // fallback
});

