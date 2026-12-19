import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeClipPlacement,
  getPresetTransform,
  sortVideoClipsByLayer,
  applyVideoChromaKey,
  renderVideoClip
} from '../src/lib/video-compositor.js';

describe('Video Compositor Engine (EffectCraft Compositing)', () => {
  it('computes correct placement for fullscreen/fit video', () => {
    const clip = {
      id: 'v1_1',
      trackId: 'v1',
      transform: { layout: 'fit', scale: 1, x: 0, y: 0 }
    };
    const placement = computeClipPlacement(clip, 1080, 1920, 1920, 1080);
    assert.ok(placement.width > 0);
    assert.ok(placement.height > 0);
    assert.equal(Math.round(placement.x + placement.width / 2), 540);
  });

  it('computes correct PiP bottom-right placement', () => {
    const clip = {
      id: 'v2_pip',
      trackId: 'v2',
      transform: { layout: 'pip-br', scale: 0.35, x: 0, y: 0 }
    };
    const placement = computeClipPlacement(clip, 1080, 1920, 1280, 720);
    assert.ok(placement.width <= 1080 * 0.45);
    // Bounding box should be in the lower right half
    assert.ok(placement.x > 1080 * 0.4);
    assert.ok(placement.y > 1920 * 0.4);
  });

  it('computes PiP top-right and top-left placements', () => {
    const clipTr = {
      id: 'v2_tr',
      trackId: 'v2',
      transform: { layout: 'pip-tr', scale: 0.3, x: 0, y: 0 }
    };
    const pTr = computeClipPlacement(clipTr, 1080, 1920, 640, 360);
    assert.ok(pTr.x > 540);
    assert.ok(pTr.y < 960);

    const clipTl = {
      id: 'v2_tl',
      trackId: 'v2',
      transform: { layout: 'pip-tl', scale: 0.3, x: 0, y: 0 }
    };
    const pTl = computeClipPlacement(clipTl, 1080, 1920, 640, 360);
    assert.ok(pTl.x < 540);
    assert.ok(pTl.y < 960);
  });

  it('applies custom offsets X and Y onto placement', () => {
    const clip = {
      id: 'v2_custom',
      trackId: 'v2',
      transform: { layout: 'center', scale: 0.5, x: 50, y: -30 }
    };
    const p = computeClipPlacement(clip, 1000, 1000, 500, 500);
    // Base center would be baseW = 500, baseX = (1000-500)/2 = 250. With offset 50 -> 300
    assert.equal(p.x, 300);
    // Base center baseY = (1000-500)/2 = 250. With offset -30 -> 220
    assert.equal(p.y, 220);
  });

  it('sorts video clips in correct stacking order (V1 bottom, V2 top)', () => {
    const clips = [
      { id: 'c2', trackId: 'v2', name: 'Overlay' },
      { id: 'c1', trackId: 'v1', name: 'Main' }
    ];
    const sorted = sortVideoClipsByLayer(clips);
    assert.equal(sorted[0].trackId, 'v1');
    assert.equal(sorted[1].trackId, 'v2');
  });

  it('provides standard preset transforms for EffectCraft presets including split and centered PiP', () => {
    const pipBr = getPresetTransform('pip-br');
    assert.equal(pipBr.layout, 'pip-br');
    assert.ok(pipBr.scale <= 0.5);

    const full = getPresetTransform('fullscreen');
    assert.equal(full.layout, 'fullscreen');
    assert.equal(full.scale, 1.0);

    const splitL = getPresetTransform('split-left');
    assert.equal(splitL.layout, 'split-left');
    assert.equal(splitL.scale, 1.0);

    const splitR = getPresetTransform('split-right');
    assert.equal(splitR.layout, 'split-right');
    assert.equal(splitR.scale, 1.0);

    const pipTc = getPresetTransform('pip-top-center');
    assert.equal(pipTc.layout, 'pip-top-center');
    assert.equal(pipTc.scale, 0.35);

    const pipBc = getPresetTransform('pip-bottom-center');
    assert.equal(pipBc.layout, 'pip-bottom-center');
    assert.equal(pipBc.scale, 0.35);
  });

  it('computes correct placement for split-left and split-right layouts', () => {
    const clipL = {
      id: 'v1_splitL',
      trackId: 'v1',
      transform: { layout: 'split-left', scale: 1.0, x: 0, y: 0 }
    };
    const pL = computeClipPlacement(clipL, 1920, 1080, 1920, 1080);
    assert.equal(pL.x, 0);
    assert.equal(pL.y, 0);
    assert.equal(pL.width, 960);
    assert.equal(pL.height, 1080);

    const clipR = {
      id: 'v2_splitR',
      trackId: 'v2',
      transform: { layout: 'split-right', scale: 1.0, x: 0, y: 0 }
    };
    const pR = computeClipPlacement(clipR, 1920, 1080, 1920, 1080);
    assert.equal(pR.x, 960);
    assert.equal(pR.y, 0);
    assert.equal(pR.width, 960);
    assert.equal(pR.height, 1080);
  });

  it('computes correct placement for pip-top-center and pip-bottom-center', () => {
    const clipTc = {
      id: 'v2_tc',
      trackId: 'v2',
      transform: { layout: 'pip-top-center', scale: 0.35, x: 0, y: 0 }
    };
    const pTc = computeClipPlacement(clipTc, 1920, 1080, 1920, 1080);
    // Center horizontally: 1920 - width / 2
    assert.equal(Math.round(pTc.x + pTc.width / 2), 960);
    // Padding at top
    assert.ok(pTc.y > 0 && pTc.y < 150);

    const clipBc = {
      id: 'v2_bc',
      trackId: 'v2',
      transform: { layout: 'pip-bottom-center', scale: 0.35, x: 0, y: 0 }
    };
    const pBc = computeClipPlacement(clipBc, 1920, 1080, 1920, 1080);
    assert.equal(Math.round(pBc.x + pBc.width / 2), 960);
    // Near bottom
    assert.ok(pBc.y > 600);
  });

  it('preserves rotation parameter in computeClipPlacement', () => {
    const clipRot = {
      id: 'v2_rot',
      trackId: 'v2',
      transform: { layout: 'fit', scale: 1.0, rot: 45 }
    };
    const p = computeClipPlacement(clipRot, 1920, 1080, 1920, 1080);
    assert.equal(p.rotation, 45);

    const clipRotAlias = {
      id: 'v2_rot2',
      trackId: 'v2',
      transform: { layout: 'fit', scale: 1.0, rotation: -90 }
    };
    const p2 = computeClipPlacement(clipRotAlias, 1920, 1080, 1920, 1080);
    assert.equal(p2.rotation, -90);
  });

  it('sorts arbitrary dynamic video tracks (v1, v2, v3, v10) in ascending layer order', () => {
    const clips = [
      { id: 'c10', trackId: 'v10', name: 'VFX 10' },
      { id: 'c1', trackId: 'v1', name: 'Base' },
      { id: 'c3', trackId: 'v3', name: 'PiP 3' },
      { id: 'c2', trackId: 'v2', name: 'PiP 2' }
    ];
    const sorted = sortVideoClipsByLayer(clips);
    const sortedTracks = sorted.map(c => c.trackId);
    assert.deepEqual(sortedTracks, ['v1', 'v2', 'v3', 'v10']);
  });

  it('applies chroma keying with green and blue screen removal plus spill suppression', () => {
    function createMockCanvas(w, h, initialPixels) {
      const data = new Uint8ClampedArray(initialPixels);
      const imgData = { data, width: w, height: h };
      const ctx = {
        drawImage() {},
        getImageData() { return imgData; },
        putImageData(d) {
          for (let i = 0; i < d.data.length; i++) {
            data[i] = d.data[i];
          }
        }
      };
      return {
        width: w,
        height: h,
        getContext() { return ctx; },
        _data: data
      };
    }

    // 1. Green Screen Test: Pixel 0 is green (0, 255, 0, 255), Pixel 1 is red foreground (220, 30, 30, 255)
    const greenPixels = [
      0, 255, 0, 255,
      220, 30, 30, 255
    ];
    const mockGreenCanvas = createMockCanvas(2, 1, greenPixels);
    applyVideoChromaKey({}, 2, 1, {
      tolerance: 0.25,
      chromaColor: '#00ff00',
      offscreenCanvas: mockGreenCanvas
    });

    // Pixel 0 (green) should be transparent (alpha = 0)
    assert.equal(mockGreenCanvas._data[3], 0);
    // Pixel 1 (red foreground) should remain opaque (alpha = 255)
    assert.equal(mockGreenCanvas._data[7], 255);

    // 2. Blue Screen Test: Pixel 0 is blue (0, 0, 255, 255), Pixel 1 is skin/yellow foreground (240, 200, 30, 255)
    const bluePixels = [
      0, 0, 255, 255,
      240, 200, 30, 255
    ];
    const mockBlueCanvas = createMockCanvas(2, 1, bluePixels);
    applyVideoChromaKey({}, 2, 1, {
      tolerance: 0.25,
      chromaColor: '#0000ff',
      offscreenCanvas: mockBlueCanvas
    });

    // Pixel 0 (blue) should be transparent (alpha = 0)
    assert.equal(mockBlueCanvas._data[3], 0);
    // Pixel 1 (yellow foreground) should remain opaque (alpha = 255)
    assert.equal(mockBlueCanvas._data[7], 255);
  });

  it('computes clip placement honoring options.baseBounds for V1 track', () => {
    const clip = {
      id: 'v1_main',
      trackId: 'v1',
      transform: { layout: 'fit', scale: 1.0, x: 0, y: 0 }
    };
    const options = {
      baseBounds: { x: 50, y: 120, width: 980, height: 551 }
    };
    const placement = computeClipPlacement(clip, 1080, 1920, 1920, 1080, options);
    assert.equal(placement.x, 50);
    assert.equal(placement.y, 120);
    assert.equal(placement.width, 980);
    assert.equal(placement.height, 551);
  });

  it('computes clip placement with options.baseBounds applying custom scale, offsets, and rotation', () => {
    const clip = {
      id: 'v1_scaled',
      trackId: 'v1',
      transform: { layout: 'fit', scale: 1.2, x: 15, y: -20, rotation: 30 }
    };
    const options = {
      baseBounds: { x: 100, y: 100, width: 500, height: 400 }
    };
    const placement = computeClipPlacement(clip, 1000, 1000, 1920, 1080, options);
    assert.equal(placement.width, 600);
    assert.equal(placement.height, 480);
    assert.equal(placement.x, 65);
    assert.equal(placement.y, 40);
    assert.equal(placement.rotation, 30);
  });

  it('handles options.baseBounds selectively across tracks and layouts (useBaseBounds, pip-br, split-left)', () => {
    const baseBounds = { x: 80, y: 90, width: 640, height: 360 };
    const options = { baseBounds };

    // Case 1: non-V1 clip with useBaseBounds: true honors options.baseBounds
    const clipV2Custom = {
      id: 'v2_custom',
      trackId: 'v2',
      transform: { useBaseBounds: true, scale: 1.0, x: 0, y: 0 }
    };
    const placementCustom = computeClipPlacement(clipV2Custom, 1920, 1080, 1920, 1080, options);
    assert.equal(placementCustom.x, 80);
    assert.equal(placementCustom.y, 90);
    assert.equal(placementCustom.width, 640);
    assert.equal(placementCustom.height, 360);

    // Case 2: clip on V2 with standard layout 'pip-br' without useBaseBounds ignores baseBounds
    const clipV2Pip = {
      id: 'v2_pip',
      trackId: 'v2',
      transform: { layout: 'pip-br', scale: 0.35, x: 0, y: 0 }
    };
    const placementWithoutBounds = computeClipPlacement(clipV2Pip, 1920, 1080, 1920, 1080);
    const placementWithBounds = computeClipPlacement(clipV2Pip, 1920, 1080, 1920, 1080, options);
    assert.deepEqual(placementWithBounds, placementWithoutBounds);
    assert.ok(placementWithBounds.x > 1920 * 0.5);
    assert.ok(placementWithBounds.y > 1080 * 0.5);

    // Case 3: clip on V1 with explicit layout 'split-left' honors split layout and does not collapse to baseBounds
    const clipV1Split = {
      id: 'v1_split',
      trackId: 'v1',
      transform: { layout: 'split-left', scale: 1.0, x: 0, y: 0 }
    };
    const placementSplit = computeClipPlacement(clipV1Split, 1920, 1080, 1920, 1080, options);
    assert.equal(placementSplit.x, 0);
    assert.equal(placementSplit.y, 0);
    assert.equal(placementSplit.width, 960);
    assert.equal(placementSplit.height, 1080);
  });

  it('verifies renderVideoClip forwards options to computeClipPlacement and draws with calculated baseBounds placement', () => {
    const drawCalls = [];
    const mockCtx = {
      save() {},
      restore() {},
      drawImage(...args) {
        drawCalls.push(args);
      }
    };
    const mockVideo = {
      videoWidth: 1920,
      videoHeight: 1080
    };
    const clip = {
      id: 'v1_render',
      trackId: 'v1',
      videoElement: mockVideo,
      transform: { layout: 'fit', scale: 1.0, x: 0, y: 0 }
    };
    const options = {
      baseBounds: { x: 50, y: 120, width: 980, height: 551 }
    };

    renderVideoClip(mockCtx, clip, 1920, 1080, options);

    assert.equal(drawCalls.length, 1);
    const [renderedSource, drawX, drawY, drawW, drawH] = drawCalls[0];
    assert.equal(renderedSource, mockVideo);
    assert.equal(drawX, 50);
    assert.equal(drawY, 120);
    assert.equal(drawW, 980);
    assert.equal(drawH, 551);
  });

  it('allows stretching width and height independently with scaleX and scaleY without affecting the other dimension', () => {
    const baseClip = {
      id: 'v1_fit',
      trackId: 'v1',
      transform: { layout: 'fit', scale: 1.0, scaleX: 1.0, scaleY: 1.0, x: 0, y: 0 }
    };
    const pBase = computeClipPlacement(baseClip, 1000, 1000, 1000, 500);
    // Base fit for 1000x500 in 1000x1000 is 1000x500
    assert.equal(pBase.width, 1000);
    assert.equal(pBase.height, 500);

    // Stretch width only (scaleX: 1.5, scaleY: 1.0)
    const stretchWClip = {
      id: 'v1_w_stretch',
      trackId: 'v1',
      transform: { layout: 'fit', scaleX: 1.5, scaleY: 1.0, x: 0, y: 0 }
    };
    const pW = computeClipPlacement(stretchWClip, 1000, 1000, 1000, 500);
    assert.equal(pW.width, 1500); // 1000 * 1.5
    assert.equal(pW.height, 500); // Height unchanged!

    // Stretch height only (scaleX: 1.0, scaleY: 1.8)
    const stretchHClip = {
      id: 'v1_h_stretch',
      trackId: 'v1',
      transform: { layout: 'fit', scaleX: 1.0, scaleY: 1.8, x: 0, y: 0 }
    };
    const pH = computeClipPlacement(stretchHClip, 1000, 1000, 1000, 500);
    assert.equal(pH.width, 1000); // Width unchanged!
    assert.equal(pH.height, 900); // 500 * 1.8
  });

  it('preserves full backward compatibility for legacy clips with only uniform scale', () => {
    const legacyClip = {
      id: 'legacy_v1',
      trackId: 'v1',
      transform: { layout: 'fit', scale: 0.5, x: 0, y: 0 }
    };
    const pLegacy = computeClipPlacement(legacyClip, 1000, 1000, 1000, 500);
    assert.equal(pLegacy.width, 500); // 1000 * 0.5
    assert.equal(pLegacy.height, 250); // 500 * 0.5
  });

  it('guarantees getPresetTransform resets scaleX and scaleY to preset scale to prevent stale stretch leaks', () => {
    const prevTransform = { layout: 'fit', scaleX: 2.0, scaleY: 0.5, x: 50, y: 50 };
    const presetTransform = getPresetTransform('fit');
    assert.equal(presetTransform.scale, 1.0);
    assert.equal(presetTransform.scaleX, 1.0);
    assert.equal(presetTransform.scaleY, 1.0);

    const merged = { ...prevTransform, ...presetTransform };
    const pFit = computeClipPlacement({ transform: merged }, 1000, 1000, 1000, 500);
    assert.equal(pFit.width, 1000);
    assert.equal(pFit.height, 500);

    const pipBrPreset = getPresetTransform('pip-br');
    assert.equal(pipBrPreset.scale, 0.35);
    assert.equal(pipBrPreset.scaleX, 0.35);
    assert.equal(pipBrPreset.scaleY, 0.35);
  });

  it('supports independent stretch in cover and baseBounds layouts', () => {
    const coverClip = {
      id: 'v1_cover',
      trackId: 'v1',
      transform: { layout: 'cover', scaleX: 1.2, scaleY: 0.8 }
    };
    const pCover = computeClipPlacement(coverClip, 1000, 1000, 1000, 500);
    assert.equal(pCover.width, 2400); // 1000 * 2 (cover factor) * 1.2
    assert.equal(pCover.height, 800);  // 500 * 2 (cover factor) * 0.8

    const bbClip = {
      id: 'v1_bb',
      trackId: 'v1',
      transform: { layout: 'fit', scaleX: 1.4, scaleY: 0.6 }
    };
    const pBb = computeClipPlacement(bbClip, 1000, 1000, 1000, 500, {
      baseBounds: { x: 100, y: 100, width: 500, height: 400 }
    });
    assert.equal(pBb.width, 700); // 500 * 1.4
    assert.equal(pBb.height, 240); // 400 * 0.6
  });
});


