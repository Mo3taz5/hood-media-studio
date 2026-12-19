import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIMENSION_PRESETS,
  parseDimensionValue,
  findMatchingPresetKey,
  formatAspectRatioString,
  swapDimensions,
  scaleDimensions,
  clampDimensions,
  computeLayoutOffsets,
} from '../src/lib/canvas-dimensions.js';

describe('Canvas & Video Dimensions Engine', () => {
  it('has comprehensive dimension presets configured', () => {
    assert.ok(DIMENSION_PRESETS['16:9']);
    assert.equal(DIMENSION_PRESETS['16:9'].width, 1920);
    assert.equal(DIMENSION_PRESETS['16:9'].height, 1080);
    assert.equal(DIMENSION_PRESETS['16:9'].aspect, 16 / 9);

    assert.ok(DIMENSION_PRESETS['9:16']);
    assert.equal(DIMENSION_PRESETS['9:16'].width, 1080);
    assert.equal(DIMENSION_PRESETS['9:16'].height, 1920);

    assert.ok(DIMENSION_PRESETS['4:5']);
    assert.equal(DIMENSION_PRESETS['4:5'].width, 1080);
    assert.equal(DIMENSION_PRESETS['4:5'].height, 1350);

    assert.ok(DIMENSION_PRESETS['1:1']);
    assert.equal(DIMENSION_PRESETS['1:1'].width, 1080);
    assert.equal(DIMENSION_PRESETS['1:1'].height, 1080);

    assert.ok(DIMENSION_PRESETS['21:9']);
    assert.equal(DIMENSION_PRESETS['21:9'].width, 2560);
    assert.equal(DIMENSION_PRESETS['21:9'].height, 1080);
  });

  it('parses preset keys accurately', () => {
    const res169 = parseDimensionValue('16:9');
    assert.equal(res169.width, 1920);
    assert.equal(res169.height, 1080);
    assert.equal(res169.presetId, '16:9');

    const res916 = parseDimensionValue('9:16');
    assert.equal(res916.width, 1080);
    assert.equal(res916.height, 1920);
    assert.equal(res916.presetId, '9:16');

    const res45 = parseDimensionValue('4:5');
    assert.equal(res45.width, 1080);
    assert.equal(res45.height, 1350);
    assert.equal(res45.presetId, '4:5');

    const res11 = parseDimensionValue('1:1');
    assert.equal(res11.width, 1080);
    assert.equal(res11.height, 1080);
    assert.equal(res11.presetId, '1:1');
  });

  it('parses legacy single height numbers with backward compatibility', () => {
    const res1350 = parseDimensionValue('1350');
    assert.equal(res1350.width, 1080);
    assert.equal(res1350.height, 1350);
    assert.equal(res1350.presetId, '4:5');

    const res1920 = parseDimensionValue('1920');
    assert.equal(res1920.width, 1080);
    assert.equal(res1920.height, 1920);
    assert.equal(res1920.presetId, '9:16');

    const res1080 = parseDimensionValue('1080');
    assert.equal(res1080.width, 1080);
    assert.equal(res1080.height, 1080);
    assert.equal(res1080.presetId, '1:1');
  });

  it('parses explicit WxH dimensions and custom resolutions', () => {
    const resLandscape = parseDimensionValue('1920x1080');
    assert.equal(resLandscape.width, 1920);
    assert.equal(resLandscape.height, 1080);
    assert.equal(resLandscape.presetId, '16:9');

    const res2K = parseDimensionValue('2560x1440');
    assert.equal(res2K.width, 2560);
    assert.equal(res2K.height, 1440);
    assert.equal(res2K.presetId, '16:9');

    const resCustom = parseDimensionValue('1200x800');
    assert.equal(resCustom.width, 1200);
    assert.equal(resCustom.height, 800);
    assert.equal(resCustom.presetId, 'custom');
  });

  it('identifies matching preset keys or custom correctly', () => {
    assert.equal(findMatchingPresetKey(1920, 1080), '16:9');
    assert.equal(findMatchingPresetKey(1280, 720), '16:9');
    assert.equal(findMatchingPresetKey(1080, 1920), '9:16');
    assert.equal(findMatchingPresetKey(1080, 1350), '4:5');
    assert.equal(findMatchingPresetKey(1080, 1080), '1:1');
    assert.equal(findMatchingPresetKey(2560, 1080), '21:9');
    assert.equal(findMatchingPresetKey(1400, 900), 'custom');
  });

  it('formats aspect ratio strings accurately', () => {
    assert.equal(formatAspectRatioString(1920, 1080), '16:9');
    assert.equal(formatAspectRatioString(1280, 720), '16:9');
    assert.equal(formatAspectRatioString(1080, 1920), '9:16');
    assert.equal(formatAspectRatioString(1080, 1350), '4:5');
    assert.equal(formatAspectRatioString(1080, 1080), '1:1');
    assert.equal(formatAspectRatioString(2560, 1080), '21:9');
  });

  it('swaps width and height cleanly', () => {
    const swapped = swapDimensions(1920, 1080);
    assert.equal(swapped.width, 1080);
    assert.equal(swapped.height, 1920);

    const swappedBack = swapDimensions(swapped.width, swapped.height);
    assert.equal(swappedBack.width, 1920);
    assert.equal(swappedBack.height, 1080);
  });

  it('scales dimensions with bounds clamping', () => {
    const half = scaleDimensions(1920, 1080, 0.5);
    assert.equal(half.width, 960);
    assert.equal(half.height, 540);

    const double = scaleDimensions(1920, 1080, 2);
    assert.equal(double.width, 3840);
    assert.equal(double.height, 2160);
  });

  it('clamps dimensions within safe boundaries', () => {
    const clampedSmall = clampDimensions(50, 50);
    assert.equal(clampedSmall.width, 240);
    assert.equal(clampedSmall.height, 240);

    const clampedLarge = clampDimensions(10000, 10000);
    assert.equal(clampedLarge.width, 7680);
    assert.equal(clampedLarge.height, 7680);
  });

  it('computes layout offsets based on aspect ratio and orientation', () => {
    // 9:16 Vertical Story / Reels / TikTok (H > 1400 and H > W)
    const vertical = computeLayoutOffsets(1080, 1920);
    assert.equal(vertical.topOffset, 150);
    assert.equal(vertical.bottomOffset, 280);
    assert.equal(vertical.isVerticalStory, true);
    assert.equal(vertical.isLandscape, false);

    // 16:9 Landscape YouTube (W > H)
    const landscape = computeLayoutOffsets(1920, 1080);
    assert.equal(landscape.topOffset, 0);
    assert.equal(landscape.bottomOffset, 0);
    assert.equal(landscape.isVerticalStory, false);
    assert.equal(landscape.isLandscape, true);

    // 4:5 Feed Post (1080x1350)
    const feed = computeLayoutOffsets(1080, 1350);
    assert.equal(feed.topOffset, 0);
    assert.equal(feed.bottomOffset, 0);
    assert.equal(feed.isVerticalStory, false);

    // 1:1 Square (1080x1080)
    const square = computeLayoutOffsets(1080, 1080);
    assert.equal(square.topOffset, 0);
    assert.equal(square.bottomOffset, 0);
  });
});
