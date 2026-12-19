import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultTimelineState,
  createVideoClip,
  addClip,
  addTrack,
  moveClip,
  reorderTracks,
  findClip,
  getActiveClipsAtTime
} from '../src/lib/multitrack-state.js';
import {
  computeClipPlacement,
  sortVideoClipsByLayer,
  compositeVideoLayers
} from '../src/lib/video-compositor.js';

describe('Multi-Layer Timeline Control & Layer Transform Engine', () => {
  it('resolves selected clip accurately regardless of layer depth', () => {
    let state = createDefaultTimelineState();
    const { state: sTrack } = addTrack(state, { type: 'video', id: 'v2', name: 'V2 Overlay' });
    state = sTrack;

    const clipV1 = createVideoClip('v1', {
      id: 'clip_v1',
      name: 'Old Base Video',
      start: 0,
      duration: 10,
      transform: { layout: 'fit', scale: 1.0, x: 0, y: 0 }
    });
    const clipV2 = createVideoClip('v2', {
      id: 'clip_v2',
      name: 'New Top Video',
      start: 0,
      duration: 10,
      transform: { layout: 'pip-br', scale: 0.35, x: 0, y: 0 }
    });

    state = addClip(state, 'v1', clipV1);
    state = addClip(state, 'v2', clipV2);

    // When clip_v1 is selected, it must resolve to clip_v1
    state.selectedClipId = 'clip_v1';
    const foundV1 = findClip(state, state.selectedClipId);
    assert.ok(foundV1 && foundV1.clip);
    assert.equal(foundV1.clip.id, 'clip_v1');
    assert.equal(foundV1.track.id, 'v1');

    // When clip_v2 is selected, it must resolve to clip_v2
    state.selectedClipId = 'clip_v2';
    const foundV2 = findClip(state, state.selectedClipId);
    assert.ok(foundV2 && foundV2.clip);
    assert.equal(foundV2.clip.id, 'clip_v2');
    assert.equal(foundV2.track.id, 'v2');
  });

  it('computes distinct bounding boxes for lower (v1) and upper (v2) clips', () => {
    const clipV1 = {
      id: 'v1_main',
      trackId: 'v1',
      transform: { layout: 'fit', scale: 1.0, x: 0, y: 0 }
    };
    const clipV2 = {
      id: 'v2_pip',
      trackId: 'v2',
      transform: { layout: 'pip-br', scale: 0.35, x: 0, y: 0 }
    };

    const canvasW = 1080;
    const canvasH = 1920;
    const baseBounds = { x: 0, y: 420, width: 1080, height: 1080 };

    const pV1 = computeClipPlacement(clipV1, canvasW, canvasH, 1920, 1080, { baseBounds });
    const pV2 = computeClipPlacement(clipV2, canvasW, canvasH, 1280, 720, { baseBounds });

    // V1 bounding box matches base bounds or full fit
    assert.equal(pV1.width, 1080);
    assert.equal(pV1.height, 1080);
    assert.equal(pV1.x, 0);
    assert.equal(pV1.y, 420);

    // V2 PiP bounding box is in lower-right quadrant with smaller dimensions
    assert.ok(pV2.width < 500);
    assert.ok(pV2.height < 500);
    assert.ok(pV2.x > 500);
    assert.ok(pV2.y > 1000);
  });

  it('allows independent resizing and offset of the lower video without affecting the upper video', () => {
    const clipV1 = {
      id: 'v1_main',
      trackId: 'v1',
      transform: { layout: 'fit', scale: 0.75, x: 50, y: -30 }
    };
    const clipV2 = {
      id: 'v2_pip',
      trackId: 'v2',
      transform: { layout: 'pip-br', scale: 0.35, x: 0, y: 0 }
    };

    const canvasW = 1000;
    const canvasH = 1000;
    const baseBounds = { x: 100, y: 100, width: 800, height: 800 };

    const pV1 = computeClipPlacement(clipV1, canvasW, canvasH, 800, 800, { baseBounds });
    const pV2 = computeClipPlacement(clipV2, canvasW, canvasH, 800, 800, { baseBounds });

    // V1 resized width should be 800 * 0.75 = 600
    assert.equal(pV1.width, 600);
    assert.equal(pV1.height, 600);
    // Center base is 100 + (800 - 600)/2 = 200, plus offset x 50 -> 250
    assert.equal(pV1.x, 250);
    // Center base y is 200, plus offset y -30 -> 170
    assert.equal(pV1.y, 170);

    // V2 remains intact in PiP position
    assert.equal(pV2.width, 350);
  });

  it('respects trackOrder when sorting active video clips by layer', () => {
    let state = createDefaultTimelineState();
    const { state: sNew } = addTrack(state, { type: 'video', id: 'v2', name: 'V2 Overlay' });
    state = sNew;

    const clip1 = { id: 'c1', trackId: 'v1', start: 0, duration: 10 };
    const clip2 = { id: 'c2', trackId: 'v2', start: 0, duration: 10 };

    // Default: trackOrder has v2 above v1 (['v2', 'v1'])
    // Stacking draws v1 first, then v2 on top
    const orderNormal = ['v2', 'v1', 'a1', 'a2', 'a3'];
    state = reorderTracks(state, orderNormal);
    const sortedNormal = sortVideoClipsByLayer([clip1, clip2], state.trackOrder);
    assert.equal(sortedNormal[0].trackId, 'v1');
    assert.equal(sortedNormal[1].trackId, 'v2');

    // Reversed layer order: user moves v1 above v2 (['v1', 'v2'])
    // Stacking draws v2 first, then v1 on top
    const orderInverted = ['v1', 'v2', 'a1', 'a2', 'a3'];
    state = reorderTracks(state, orderInverted);
    const sortedInverted = sortVideoClipsByLayer([clip1, clip2], state.trackOrder);
    assert.equal(sortedInverted[0].trackId, 'v2');
    assert.equal(sortedInverted[1].trackId, 'v1');
  });

  it('allows moving clips between video layers (v1 <-> v2)', () => {
    let state = createDefaultTimelineState();
    const { state: sNew } = addTrack(state, { type: 'video', id: 'v2', name: 'V2 Overlay' });
    state = sNew;

    const clipV1 = createVideoClip('v1', {
      id: 'clip_move_test',
      name: 'Layer Shifting Clip',
      start: 2,
      duration: 6
    });
    state = addClip(state, 'v1', clipV1);

    assert.equal(state.tracks.v1.clips.length, 1);
    assert.equal(state.tracks.v2.clips.length, 0);

    // Move from v1 to v2 (layer up)
    state = moveClip(state, 'clip_move_test', { newTrackId: 'v2' });
    assert.equal(state.tracks.v1.clips.length, 0);
    assert.equal(state.tracks.v2.clips.length, 1);
    assert.equal(state.tracks.v2.clips[0].trackId, 'v2');
    assert.equal(state.tracks.v2.clips[0].start, 2);

    // Move from v2 back to v1 (layer down)
    state = moveClip(state, 'clip_move_test', { newTrackId: 'v1' });
    assert.equal(state.tracks.v1.clips.length, 1);
    assert.equal(state.tracks.v2.clips.length, 0);
    assert.equal(state.tracks.v1.clips[0].trackId, 'v1');
  });

  it('simulates canvas layer hit testing prioritizing the topmost layer', () => {
    const clips = [
      {
        id: 'v1_clip',
        trackId: 'v1',
        placement: { x: 0, y: 0, width: 1000, height: 1000 }
      },
      {
        id: 'v2_clip',
        trackId: 'v2',
        placement: { x: 600, y: 600, width: 350, height: 350 }
      }
    ];

    const hitTestSim = (px, py, trackOrder = ['v2', 'v1']) => {
      // Sort descending (topmost rendered layer checked first)
      const sorted = [...clips].sort((a, b) => {
        const idxA = trackOrder.indexOf(a.trackId);
        const idxB = trackOrder.indexOf(b.trackId);
        return idxA - idxB;
      });

      for (const item of sorted) {
        const p = item.placement;
        if (px >= p.x && px <= p.x + p.width && py >= p.y && py <= p.y + p.height) {
          return item;
        }
      }
      return null;
    };

    // Point inside v2 overlay (e.g. 700, 700): hits v2
    const hitOverlay = hitTestSim(700, 700);
    assert.ok(hitOverlay);
    assert.equal(hitOverlay.id, 'v2_clip');

    // Point outside v2 overlay but inside v1 (e.g. 200, 200): hits v1
    const hitBase = hitTestSim(200, 200);
    assert.ok(hitBase);
    assert.equal(hitBase.id, 'v1_clip');

    // Point outside both: hits null
    const hitNone = hitTestSim(1200, 1200);
    assert.equal(hitNone, null);
  });

  it('compositeVideoLayers honors options.trackOrder to control which video is drawn on top', () => {
    const drawLog = [];
    const mockCtx = {
      save: () => {},
      restore: () => {},
      drawImage: (src) => {
        drawLog.push(src.name || src.id);
      },
      globalAlpha: 1,
      globalCompositeOperation: 'source-over'
    };

    const mockVid1 = { id: 'vid1', name: 'Video 1 (V1)', videoWidth: 1920, videoHeight: 1080 };
    const mockVid2 = { id: 'vid2', name: 'Video 2 (V2)', videoWidth: 1280, videoHeight: 720 };

    const clipV1 = {
      id: 'clip_v1',
      trackId: 'v1',
      videoElement: mockVid1,
      transform: { layout: 'fit' }
    };
    const clipV2 = {
      id: 'clip_v2',
      trackId: 'v2',
      videoElement: mockVid2,
      transform: { layout: 'fit' }
    };

    // Case A: Default trackOrder ['v2', 'v1'] -> V2 is top lane, drawn LAST (on top of V1)
    drawLog.length = 0;
    compositeVideoLayers(mockCtx, 1920, 1080, [clipV1, clipV2], { trackOrder: ['v2', 'v1'] });
    assert.deepEqual(drawLog, ['Video 1 (V1)', 'Video 2 (V2)']);

    // Case B: Inverted trackOrder ['v1', 'v2'] -> V1 is top lane, drawn LAST (on top of V2)
    drawLog.length = 0;
    compositeVideoLayers(mockCtx, 1920, 1080, [clipV1, clipV2], { trackOrder: ['v1', 'v2'] });
    assert.deepEqual(drawLog, ['Video 2 (V2)', 'Video 1 (V1)']);
  });

  it('correctly models inspector Layer Stacking promotion, demotion, and status ranks', () => {
    let state = createDefaultTimelineState();

    const clipA = createVideoClip('v1', { id: 'clip_a', name: 'Clip A', start: 0, duration: 5 });
    const clipB = createVideoClip('v2', { id: 'clip_b', name: 'Clip B', start: 0, duration: 5 });
    state = addClip(state, 'v1', clipA);
    state = addClip(state, 'v2', clipB);

    // Initial trackOrder: ['v2', 'v1', 'a1', ...]
    const trackOrder = state.trackOrder;
    const videoTracks = trackOrder.filter(id => state.tracks[id]?.type === 'video');
    assert.deepEqual(videoTracks, ['v2', 'v1']);

    // Compute rank for clipA (on v1): curIdx = 1, isBottom = true, isTop = false
    const idxA = videoTracks.indexOf('v1');
    assert.equal(idxA, 1);
    const isTopA = idxA === 0;
    const isBottomA = idxA === videoTracks.length - 1;
    assert.equal(isTopA, false);
    assert.equal(isBottomA, true);

    // Promote Clip A to Top (btnCiLayerTop action):
    state = moveClip(state, 'clip_a', { newTrackId: videoTracks[0] });
    assert.equal(state.tracks.v2.clips.some(c => c.id === 'clip_a'), true);
    assert.equal(state.tracks.v1.clips.some(c => c.id === 'clip_a'), false);

    // Demote Clip A to Bottom (btnCiLayerBottom action):
    state = moveClip(state, 'clip_a', { newTrackId: videoTracks[videoTracks.length - 1] });
    assert.equal(state.tracks.v1.clips.some(c => c.id === 'clip_a'), true);
    assert.equal(state.tracks.v2.clips.some(c => c.id === 'clip_a'), false);
  });
});
